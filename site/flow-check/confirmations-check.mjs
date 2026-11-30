// TARGETED CHECK — THE CONFIRMATIONS PACKET (owner Oct 24 2026):
// driven end to end at phone size (390×844, touch) on a fresh profile
// against a locally served build of THIS tree:
//
//   · RULING 3 (password policy): a weak password is refused by the form
//     itself, the requirements checklist standing on the form and the
//     rejection naming what is missing (a capital letter, a special
//     character); the compliant password then signs up clean.
//   · RULING 1 (speed-up spend warning): with a running research job and
//     two held 5m tokens (seeded into the save — a fresh colony has no
//     timers or tokens yet, and tokens are earned, never conjured in
//     play), the ⏩ chip opens the confirmation ledger ("You hold 2 × 5m
//     — 1 will remain"); CANCEL spends nothing (the ledger still reads
//     2 on reopen, and the save is untouched); CONFIRM spends exactly
//     one token and the server's save shows the job compressed 300,000ms.
//   · RULING 2 (deletion safeguards): Settings → colonies → Account →
//     Delete entire account… — username + password + the understanding
//     checkbox → "Schedule Deletion" does NOT delete: the account record
//     gains a deletion_execute_at ≈ now + 24h and the panel shows the
//     pending banner with the exact time; "Cancel Deletion" clears the
//     stamps and the banner, the account whole.
//
// Screenshots in shots/. Run: cd site && bun flow-check/confirmations-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4527);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-confirm";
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
    try { await screenshot(page, `${SHOTS}/confirm-fail-${id.replace(/\./g, "_")}.png`); } catch {}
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
const hasTestId = (id) => evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`);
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
// The Daily Debrief window also stands over the Cradle after a reload (it
// re-offers on a fresh session's first arrival) — close it by its own ✕
// before driving anything beneath it (probe-aim lesson, Oct 22 2026).
const dismissDebrief = async () => {
  for (let i = 0; i < 4; i++) {
    const t = await bodyText().catch(() => "");
    if (!/THE DAILY DEBRIEF/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const head = [...document.querySelectorAll('div, h1, h2, h3')].find(d => /THE DAILY DEBRIEF/i.test(d.textContent || '') && d.getBoundingClientRect().width > 200);
      let box = head;
      while (box && ![...box.querySelectorAll('button')].some(y => y.textContent.trim() === '✕')) box = box.parentElement;
      if (!box) return null;
      const b = [...box.querySelectorAll('button')].find(y => y.textContent.trim() === '✕');
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(1200);
  }
};

// ---------- boot (house pattern) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
// Port 443 (the TLS front) and this tree's dist port are shared one-at-a-time
// resources across probes: NEVER kill another run's processes — if 443 is
// held, wait for the run in flight to finish and free it.
{
  const { connect } = await import("node:net");
  const held = () => new Promise((resolve) => {
    const s = connect(443, "127.0.0.1");
    s.once("connect", () => { s.destroy(); resolve(true); });
    s.once("error", () => resolve(false));
  });
  const t0 = Date.now();
  while ((await held()) && Date.now() - t0 < 15 * 60 * 1000) {
    console.log("[cf] port 443 is held by another probe run — waiting for it to free…");
    await sleep(20000);
  }
  if (await held()) { console.error("[cf] port 443 never freed"); process.exit(2); }
}
// Claim 443 IMMEDIATELY, before the long build: the wait-then-build order
// left a window where the next queued probe could bind the port first
// (observed: a sibling run's front took it during this probe's build and
// the browser was served a foreign tree). The front only proxies — the
// backend on FLOW_PORT comes up after the build, before any navigation.
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[cf] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[cf] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[cf] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[cf] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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

const ACCOUNT = "ConfirmCrew" + String(Date.now()).slice(-6);
const ACCOUNT_ID = ACCOUNT.toLowerCase();
const GOOD_PW = "Fl0w!CrewPass";
const savePath = `${SITE_DIR}data/saves/${ACCOUNT_ID}.json`;
const accountsPath = `${SITE_DIR}data/accounts.json`;
const readJson = async (p) => JSON.parse(await readFile(p, "utf-8"));

// ---------- Journey 0 — password policy at the door, then the road in ----
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
await step("0.1", "weak password refused, naming what's missing", async () => {
  if (!firstReady) return fail("page never rendered a known surface within 180s");
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
  }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "flowtest1234"); // 12 chars + number, NO capital, NO special
  await sleep(400);
  t = await bodyText();
  if (!/At least 12 characters/.test(t) || !/capital letter/.test(t) || !/special character/.test(t)) {
    return fail("the requirements checklist is not standing on the sign-up form");
  }
  const b = await findBtn(/Create Account/i);
  if (!b) return fail("no Create Account button");
  await tap(page, b.x, b.y);
  await sleep(1200);
  t = await bodyText();
  if (!/still needs:.*capital letter.*special character/i.test(t)) {
    return fail(`rejection did not name the missing classes; saw: ${t.slice(0, 300)}`);
  }
  await screenshot(page, `${SHOTS}/confirm-1-policy.png`);
  return pass("checklist on the form; rejection named 'a capital letter, a special character'");
});

await step("0.2", "compliant password signs up; colony founded; in game", async () => {
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, GOOD_PW);
  await sleep(300);
  const b = await findBtn(/Create Account/i);
  if (!b) return fail("no Create Account button after fixing the password");
  await tap(page, b.x, b.y);
  await sleep(5000);
  let t = await bodyText();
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Confirm Cradle");
    await sleep(500);
    const fb = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (fb) { await tap(page, fb.x, fb.y); await sleep(6000); }
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  return pass(`account ${ACCOUNT} founded and in game; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// ---------- Journey 1 — the speed-up confirmation -----------------------
// Seed the earned tokens + a running research job into the server's save
// (a fresh colony has neither; tokens are earned in play, never conjured —
// the seed stands in for the earning, the spend itself is driven for real).
await step("1.0", "seed: 2× 5m tokens + a running research job", async () => {
  const saves = await readJson(savePath);
  const gid = saves.activeGameId;
  const st = saves.games[gid];
  if (!st) return fail("no active game in the save to seed");
  st.timeTokens = { "5m": 2 };
  st.researchJobs = [
    { id: "job-flow-1", techId: "w1", leaderId: st.leaders?.[0]?.id ?? "leader-1", status: "researching", startedAt: Date.now(), durationMs: 3_600_000, timeTokenMs: 0 },
  ];
  await writeFile(savePath, JSON.stringify(saves, null, 2));
  await page.send("Page.reload", {});
  await sleep(6000);
  await dismissDebrief();
  await dismissCard();
  return pass("save seeded and page reloaded");
});

const chipBtn = () => evaluate(page, `(() => {
  const root = document.querySelector('[data-testid="cradle-overview"]');
  if (!root) return null;
  const b = [...root.querySelectorAll('button')].find(x => x.offsetParent && /5m/.test(x.textContent));
  if (!b) return null;
  b.scrollIntoView({ block: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim() };
})()`);

await step("1.1", "the research row stands with its ⏩ 5m chip", async () => {
  if (!(await hasTestId("cradle-overview"))) {
    const door = await findBtn(/Great Hall/i);
    if (door) { await tap(page, door.x, door.y); await sleep(2500); await dismissCard(); }
  }
  if (!(await hasTestId("cradle-overview"))) return fail("cradle-overview not reachable");
  const chip = await chipBtn();
  if (!chip) return fail("no 5m speedup chip on the overview");
  return pass(`chip: ${chip.text}`);
});

await step("1.2", "chip tap opens the confirmation ledger — nothing spent yet", async () => {
  const chip = await chipBtn();
  await tap(page, chip.x, chip.y);
  await sleep(1200);
  if (!(await hasTestId("speedup-confirm"))) return fail("speedup-confirm did not open");
  const t = await bodyText();
  if (!/You hold 2 × 5m — 1 will remain/.test(t)) return fail(`ledger line wrong; saw: ${t.slice(0, 400)}`);
  if (!/Spend 1 × 5m time token on/.test(t)) return fail("the spend sentence (count × size, on the job) is missing");
  await screenshot(page, `${SHOTS}/confirm-2-speedup.png`);
  const saves = await readJson(savePath);
  const st = saves.games[saves.activeGameId];
  if ((st.timeTokens?.["5m"] ?? 0) !== 2) return fail("a token vanished before any confirm");
  return pass("ledger: cost 1 × 5m, time it buys, 'You hold 2 × 5m — 1 will remain'; save untouched");
});

await step("1.3", "CANCEL spends nothing", async () => {
  const cancel = await evaluate(page, `(() => {
    const m = document.querySelector('[data-testid="speedup-confirm"]');
    const b = m && [...m.querySelectorAll('button')].find(x => x.textContent.trim() === 'Cancel');
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, h: r.height };
  })()`);
  if (!cancel) return fail("no Cancel button in the confirmation");
  if (cancel.h < 44) return fail(`Cancel button under the 44px floor: ${cancel.h}`);
  await tap(page, cancel.x, cancel.y);
  await sleep(1000);
  if (await hasTestId("speedup-confirm")) return fail("confirmation stayed open after Cancel");
  const saves = await readJson(savePath);
  const st = saves.games[saves.activeGameId];
  if ((st.timeTokens?.["5m"] ?? 0) !== 2) return fail("cancel spent a token");
  if ((st.researchJobs?.[0]?.timeTokenMs ?? 0) !== 0) return fail("cancel compressed the timer");
  return pass("modal closed; holdings still 2; timer untouched");
});

await step("1.4", "CONFIRM spends exactly one token, compressing the job 5 minutes", async () => {
  const chip = await chipBtn();
  await tap(page, chip.x, chip.y);
  await sleep(1000);
  const spend = await evaluate(page, `(() => {
    const m = document.querySelector('[data-testid="speedup-confirm"]');
    const b = m && [...m.querySelectorAll('button')].find(x => /Spend 1 × 5m/.test(x.textContent));
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, h: r.height, disabled: !!b.disabled };
  })()`);
  if (!spend) return fail("no Spend button in the confirmation");
  if (spend.disabled) return fail("Spend disabled on a fresh timer (should buy the full 5m)");
  if (spend.h < 44) return fail(`Spend button under the 44px floor: ${spend.h}`);
  await tap(page, spend.x, spend.y);
  await sleep(3500);
  if (await hasTestId("speedup-confirm")) return fail("confirmation stayed open after Spend");
  const saves = await readJson(savePath);
  const st = saves.games[saves.activeGameId];
  if ((st.timeTokens?.["5m"] ?? 0) !== 1) return fail(`holdings after spend: ${st.timeTokens?.["5m"]} (want 1)`);
  if ((st.researchJobs?.[0]?.timeTokenMs ?? 0) !== 300_000) return fail(`job timeTokenMs: ${st.researchJobs?.[0]?.timeTokenMs} (want 300000)`);
  await screenshot(page, `${SHOTS}/confirm-3-spent.png`);
  return pass("one token spent server-side; job compressed exactly 300,000ms");
});

// ---------- Journey 2 — the deletion cooldown ---------------------------
await step("2.1", "schedule deletion: account gains a 24h execute stamp, nothing deleted", async () => {
  await dismissDebrief();
  await dismissCard();
  // the colonies panel rides the stash sheet (the profile door, top-left)
  const sheetBtn = await evaluate(page, `(() => {
    const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /Stash/i.test(x.getAttribute('aria-label') || x.textContent || ''));
    if (b) { const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }
    return null;
  })()`);
  if (sheetBtn) { await tap(page, sheetBtn.x, sheetBtn.y); await sleep(1500); }
  let colonies = await findBtn(/Your colonies/i);
  if (!colonies) {
    // fall back: the avatar (first round button at the top-left of the chrome)
    await tap(page, 36, 36);
    await sleep(1500);
    colonies = await findBtn(/Your colonies/i);
  }
  if (!colonies) return fail("could not open the colonies panel");
  await tap(page, colonies.x, colonies.y);
  await sleep(2500);
  const del = await findBtn(/Delete entire account/i);
  if (!del) return fail("no 'Delete entire account…' door in the Account section");
  await tap(page, del.x, del.y);
  await sleep(1200);
  let t = await bodyText();
  if (!/24-hour cooldown/.test(t)) return fail("TrashConfirm does not state the cooldown");
  // username + password + the understanding checkbox — scoped to the
  // TrashConfirm block itself (the panel carries other inputs: the
  // found-a-colony name field would eat a global first-text-input pick)
  const scoped = (inner) => `(() => {
    const btn = [...document.querySelectorAll('button')].find(x => x.offsetParent && /Schedule Deletion/.test(x.textContent));
    let box = btn;
    while (box && !/24-hour cooldown/.test(box.textContent || '')) box = box.parentElement;
    if (!box) return false;
    ${inner}
  })()`;
  const fillDiag = await evaluate(page, scoped(`
    const set = (inp, v) => { if (!inp) return false; const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value'); p.set.call(inp, v); inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); return inp.value === v; };
    // the username input carries NO type attribute in the markup (it defaults
    // to text) — an attribute selector for [type="text"] walks straight past
    // it; autocomplete="username" is its real handle.
    const uInp = box.querySelector('input[autocomplete="username"]') || [...box.querySelectorAll('input')].find(i => i.type === 'text');
    const uOk = set(uInp, ${JSON.stringify(ACCOUNT)});
    const pOk = set(box.querySelector('input[type="password"]'), ${JSON.stringify(GOOD_PW)});
    const c = box.querySelector('input[type="checkbox"]');
    if (c && !c.checked) c.click();
    return { uOk, pOk, ck: !!c && c.checked };
  `));
  if (!fillDiag || !fillDiag.uOk || !fillDiag.pOk || !fillDiag.ck) {
    return fail(`the confirm form did not take the fill (probe): ${JSON.stringify(fillDiag)}`);
  }
  await sleep(600);
  const sched = await findBtn(/Schedule Deletion/i);
  if (!sched) return fail("no Schedule Deletion button");
  if (sched.disabled) return fail("Schedule Deletion still disabled with username + password + understanding given");
  const before = Date.now();
  await tap(page, sched.x, sched.y);
  await sleep(3500);
  t = await bodyText();
  if (!/Account deletion scheduled/.test(t)) return fail("the pending banner did not appear after scheduling");
  const accounts = await readJson(accountsPath);
  const rec = accounts[ACCOUNT_ID];
  if (!rec) return fail("the account record is GONE — scheduling deleted it");
  const exec = rec.deletion_execute_at ?? rec.deletionExecuteAt;
  if (!exec) return fail("no deletion execute stamp on the account record");
  const drift = Math.abs(exec - (before + 24 * 60 * 60 * 1000));
  if (drift > 10 * 60 * 1000) return fail(`execute stamp off the 24h mark by ${Math.round(drift / 60000)} minutes`);
  await screenshot(page, `${SHOTS}/confirm-4-deletion-pending.png`);
  return pass(`pending banner stands; execute stamp = request + 24h (drift ${Math.round(drift / 1000)}s); account intact`);
});

await step("2.2", "CANCEL inside the window clears the stamps — account whole", async () => {
  const cancel = await findBtn(/Cancel Deletion/i);
  if (!cancel) return fail("no Cancel Deletion door on the pending banner");
  if (cancel.h < 44) return fail(`Cancel Deletion under the 44px floor: ${cancel.h}`);
  await tap(page, cancel.x, cancel.y);
  await sleep(3000);
  const t = await bodyText();
  if (/Account deletion scheduled/.test(t)) return fail("pending banner still standing after cancel");
  const accounts = await readJson(accountsPath);
  const rec = accounts[ACCOUNT_ID];
  if (!rec) return fail("account missing after cancel");
  if (rec.deletion_execute_at || rec.deletionExecuteAt) return fail("execute stamp survived the cancel");
  await screenshot(page, `${SHOTS}/confirm-5-deletion-cancelled.png`);
  return pass("banner gone; stamps cleared; account record whole");
});

// ---------- Journey 3 — the token lock (owner Oct 24 2026, 02:13) --------
// The lock is set in the Stash beside the token counts, each way taking an
// armed confirm press. While locked the chip stays visible and tappable but
// answers with the one-line notice and opens no confirmation — and the save
// proves nothing spent. Unlocking restores confirm-then-spend exactly.
const openStash = async () => {
  const sheetBtn = await evaluate(page, `(() => {
    const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /Stash/i.test(x.getAttribute('aria-label') || x.textContent || ''));
    if (b) { const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }
    return null;
  })()`);
  if (sheetBtn) { await tap(page, sheetBtn.x, sheetBtn.y); await sleep(1500); }
  if (!(await hasTestId("token-lock-row"))) { await tap(page, 36, 36); await sleep(1500); }
  return hasTestId("token-lock-row");
};
const lockToggle = () => evaluate(page, `(() => {
  const b = document.querySelector('[data-testid="token-lock-toggle"]');
  if (!b) return null;
  b.scrollIntoView({ block: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, h: r.height, text: b.textContent.trim() };
})()`);
const lockConfirm = () => evaluate(page, `(() => {
  const b = document.querySelector('[data-testid="token-lock-confirm"]');
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, h: r.height, text: b.textContent.trim() };
})()`);
const readState = async () => {
  const saves = await readJson(savePath);
  return saves.games[saves.activeGameId];
};
const goOverview = async () => {
  if (await hasTestId("cradle-overview")) return true;
  const door = await findBtn(/Great Hall/i);
  if (door) { await tap(page, door.x, door.y); await sleep(2500); await dismissCard(); }
  return hasTestId("cradle-overview");
};

await step("3.1", "SET THE LOCK in the Stash: arm, confirm — the flag lands server-side", async () => {
  await page.send("Page.reload", {});
  await sleep(6000);
  await dismissDebrief();
  await dismissCard();
  if (!(await openStash())) return fail("token-lock row not reachable in the Stash sheet");
  const tog = await lockToggle();
  if (!tog) return fail("no lock toggle beside the token counts");
  if (!/Lock speed-ups/.test(tog.text)) return fail(`toggle should offer the lock; saw: ${tog.text}`);
  if (tog.h < 44) return fail(`lock toggle under the 44px floor: ${tog.h}`);
  await tap(page, tog.x, tog.y);
  await sleep(800);
  const conf = await lockConfirm();
  if (!conf) return fail("the first tap flipped it — no armed confirm press appeared");
  if (!/Confirm — lock them/.test(conf.text)) return fail(`confirm label wrong; saw: ${conf.text}`);
  await tap(page, conf.x, conf.y);
  await sleep(3000);
  const st = await readState();
  if (st.timeTokensLocked !== true) return fail("server state does not carry the lock after the confirmed press");
  const t = await bodyText();
  if (!/Locked — no speed-up can be spent/.test(t)) return fail("the Stash does not show the locked state");
  await screenshot(page, `${SHOTS}/confirm-6-lock-set.png`);
  return pass("armed confirm set the lock; save carries timeTokensLocked=true; Stash shows Locked");
});

await step("3.2", "LOCKED SPEND REFUSED: chip answers one line, no confirmation, nothing spent", async () => {
  await page.send("Page.reload", {});
  await sleep(6000);
  await dismissDebrief();
  await dismissCard();
  if (!(await goOverview())) return fail("cradle-overview not reachable");
  const chip = await chipBtn();
  if (!chip) return fail("the 5m chip vanished while locked (Button Is Always There)");
  if (!/🔒/.test(chip.text)) return fail(`chip does not wear the lock; saw: ${chip.text}`);
  await tap(page, chip.x, chip.y);
  await sleep(1200);
  if (await hasTestId("speedup-confirm")) return fail("the confirmation opened while locked");
  if (!(await hasTestId("speedup-locked-notice"))) return fail("no one-line locked notice after the chip tap");
  const st = await readState();
  if ((st.timeTokens?.["5m"] ?? 0) !== 1) return fail("a token was spent while locked");
  if ((st.researchJobs?.[0]?.timeTokenMs ?? 0) !== 300_000) return fail("the timer moved while locked");
  await screenshot(page, `${SHOTS}/confirm-7-locked-refused.png`);
  return pass("chip visible with 🔒; one-line notice; no confirmation; holdings and timer untouched");
});

await step("3.3", "THE LOCK SURVIVES RELOAD: the Stash still reads Locked", async () => {
  await page.send("Page.reload", {});
  await sleep(6000);
  await dismissDebrief();
  await dismissCard();
  const st = await readState();
  if (st.timeTokensLocked !== true) return fail("the lock did not persist server-side");
  if (!(await openStash())) return fail("token-lock row not reachable after reload");
  const t = await bodyText();
  if (!/Locked — no speed-up can be spent/.test(t)) return fail("Stash does not read Locked after reload");
  const tog = await lockToggle();
  if (!tog || !/Unlock speed-ups/.test(tog.text)) return fail("toggle does not offer the unlock after reload");
  return pass("flag persisted; Stash reads Locked; the unlock is on offer");
});

await step("3.4", "UNLOCK: arm, confirm — the flag clears server-side", async () => {
  const tog = await lockToggle();
  if (!tog) return fail("no unlock toggle");
  await tap(page, tog.x, tog.y);
  await sleep(800);
  const conf = await lockConfirm();
  if (!conf) return fail("the first tap lifted it — no armed confirm press appeared");
  if (!/Confirm — unlock them/.test(conf.text)) return fail(`confirm label wrong; saw: ${conf.text}`);
  await tap(page, conf.x, conf.y);
  await sleep(3000);
  const st = await readState();
  if (st.timeTokensLocked !== false) return fail("server state still locked after the confirmed unlock");
  const t = await bodyText();
  if (!/Unlocked — speed-ups can be spent/.test(t)) return fail("the Stash does not show the unlocked state");
  await screenshot(page, `${SHOTS}/confirm-8-unlocked.png`);
  return pass("armed confirm lifted the lock; save carries timeTokensLocked=false");
});

await step("3.5", "UNLOCKED: confirm-then-spend works exactly as Ruling 1 left it", async () => {
  await page.send("Page.reload", {});
  await sleep(6000);
  await dismissDebrief();
  await dismissCard();
  if (!(await goOverview())) return fail("cradle-overview not reachable");
  const chip = await chipBtn();
  if (!chip) return fail("no 5m chip after unlock");
  if (/🔒/.test(chip.text)) return fail("chip still wears the lock after unlock");
  await tap(page, chip.x, chip.y);
  await sleep(1200);
  if (!(await hasTestId("speedup-confirm"))) return fail("confirmation did not open after unlock");
  const spend = await evaluate(page, `(() => {
    const m = document.querySelector('[data-testid="speedup-confirm"]');
    const b = m && [...m.querySelectorAll('button')].find(x => /Spend 1 × 5m/.test(x.textContent));
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, disabled: !!b.disabled };
  })()`);
  if (!spend) return fail("no Spend button in the post-unlock confirmation");
  if (spend.disabled) return fail("Spend disabled after unlock (the job still has floor headroom)");
  await tap(page, spend.x, spend.y);
  await sleep(3500);
  const st = await readState();
  if ((st.timeTokens?.["5m"] ?? 0) !== 0) return fail(`holdings after post-unlock spend: ${st.timeTokens?.["5m"]} (want 0)`);
  if ((st.researchJobs?.[0]?.timeTokenMs ?? 0) !== 600_000) return fail(`job timeTokenMs: ${st.researchJobs?.[0]?.timeTokenMs} (want 600000)`);
  await screenshot(page, `${SHOTS}/confirm-9-unlocked-spend.png`);
  return pass("confirmation opened; one token spent; job compressed to 600,000ms total");
});

// ---------- verdict -------------------------------------------------------
await sleep(500);
const fails = results.filter((r) => r.status !== "PASS");
console.log(`\n[cf] ${results.length - fails.length}/${results.length} PASS · JS exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 5)) console.log(`[cf] EXC: ${e}`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails.length || exceptions.length ? 1 : 0);
