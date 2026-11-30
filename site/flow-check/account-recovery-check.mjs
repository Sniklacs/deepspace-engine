// ACCOUNT RECOVERY CHECK (Nov 6 2026) — email on accounts, the
// forgot-password door, the reset page, and the owner's keyed recovery,
// driven end to end at phone size (390×844).
//
// ARCHITECTURE — two servers, one data dir:
//   • The SPA legs run the HOUSE way: dist build → serve-dist.mjs →
//     tls-front (127.0.0.2) → Chrome under the world host.
//   • The raw routes (/reset-password, /owner-recover) are transport
//     wiring that serve-dist does not carry — so a Vite dev server of
//     the same tree stands on 127.0.0.1:4551 as the raw-route origin.
//     Its dev routes wire the very same handlers from the same source,
//     and both servers read/write this worktree's data/ per call, so a
//     token recorded by one is spendable on the other. (Driving the
//     whole SPA through vite dev failed twice: Chrome cannot pull the
//     dev module graph through the harness forwarder; the reset page
//     is plain HTML and rides it fine.)
//
// ISOLATION: serve-dist on 4671, dev on 4672, CDP 9571, TLS front on
// 127.0.0.3. The 443/455x ranges are other crews' ground tonight —
// the preflight and two hand probes caught their fronts/servers on
// 127.0.0.1:443 and 4552 mid-run — so this crew camps far out. The
// runner must export FLOW_CDP_PORT=9571 AND FLOW_BIND_IP=127.0.0.3
// (lib.mjs freezes both at import: the CDP port and Chrome's
// host-resolver target for the world host).
//
// Journey: fresh profile → /play (no landing stash → straight to auth)
// → login tab shows the Forgot door from frame one → stranger sign-up
// WITH email (asserted in data/accounts.json) → sign out → Forgot by
// colony name → the honest no-mail note (no RESEND_API_KEY here) + a
// hashed token in the ledger → a token minted at the module layer (the
// letter this env cannot send) is spent on the real reset page → old
// password refused, new password walks in → the pre-reset session
// token is dead → owner recovery over real HTTP: 404 without/with the
// wrong key, 200 with it → second account logs in on the reset
// password, its old session dead too.
// Run: cd site && FLOW_CDP_PORT=9571 bun flow-check/account-recovery-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-account-recovery/", import.meta.url).pathname;
const PORT = 4671;               // serve-dist
const DEV_PORT = 4672;           // vite dev (raw routes only)
const BIND_IP = "127.0.0.3";     // tls front (must equal FLOW_BIND_IP)
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const RAW_BASE = `http://127.0.0.1:${DEV_PORT}`;
const OWNER_KEY = "recovery-drive-key";
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-account-recovery";
const W = 390, H = 844;
const STAMP = String(Date.now()).slice(-6);
const PLAYER = `Recovery${STAMP}`;
const PLAYER2 = `Rescue${STAMP}`;
const EMAIL = `recovery${STAMP}@example.com`;
const PW1 = "Dr1ve!Passw0rd";
const PW2 = "Dr1ve!NewPass9";
const PW3 = "Dr1ve!Reset77";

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
    try { await screenshot(page, `${SHOTS}/fail-${id.replace(/\./g, "_")}.png`); } catch {}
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
const tapBtn = async (re, exact = false) => {
  const b = await findBtn(re, exact);
  if (!b) return false;
  await tap(page, b.x, b.y);
  return true;
};
/** findBtn demands a laid-out element (offsetParent) — in the first
 *  paint after a reload the text can be readable while the button is
 *  not yet tappable. Poll the tap itself until it lands or time runs
 *  out (legs 1 and 8 each lost a run to this race). */
const tapWhenReady = async (re, exact = false, ms = 25000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await tapBtn(re, exact)) return true;
    await sleep(1000);
  }
  return false;
};
/** The AuthScreen's tab and its submit share the "Log In" label — the
 *  submit is the LAST matching button in DOM order. */
const tapSubmitLogin = async () => {
  const pt = await evaluate(page, `(() => {
    const bs = [...document.querySelectorAll('button')].filter(x => x.offsetParent && x.textContent.trim() === 'Log In');
    const b = bs[bs.length - 1];
    if (!b) return null;
    b.scrollIntoView({ block: 'nearest' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (!pt) return false;
  await tap(page, pt.x, pt.y);
  return true;
};
async function waitFor(re, ms = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await bodyText().catch(() => "");
    if (re.test(t)) return true;
    await sleep(1200);
  }
  return false;
}
/** Module-layer acts against the same data dir both servers write:
 *  create account two with a live session; mint a raw reset token for
 *  account one (the letter this env cannot send). Prints JSON. */
function mintScript(mode) {
  const code = `
    const auth = await import(${JSON.stringify(SITE_DIR + "src/game/auth.ts")});
    const reset = await import(${JSON.stringify(SITE_DIR + "src/game/password-reset.ts")});
    if (${JSON.stringify(mode)} === "second") {
      const su = await auth.signup(${JSON.stringify(PLAYER2)}, ${JSON.stringify(PW1)}, ${JSON.stringify("rescue" + STAMP + "@example.com")});
      console.log(JSON.stringify({ token: su.token }));
    } else {
      let raw = "";
      const sendMail = async ({ link }) => { raw = new URL(link, "http://local.invalid").searchParams.get("token"); return { sent: true }; };
      await reset.requestPasswordReset({ identifier: ${JSON.stringify(PLAYER.toLowerCase())}, baseUrl: "", sendMail });
      console.log(JSON.stringify({ raw }));
    }`;
  const out = execFileSync("bun", ["-e", code], {
    cwd: SITE_DIR,
    env: { ...process.env, DATABASE_URL: "", POSTGRES_URL: "" },
    encoding: "utf8",
  });
  return JSON.parse(out.trim().split("\n").pop());
}

await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });
for (const f of ["accounts.json", "sessions.json", "password-resets.json", "market.json"]) {
  await rm(`${SITE_DIR}data/${f}`, { force: true });
}
await rm(`${SITE_DIR}data/saves`, { recursive: true, force: true });
await sleep(500);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[recovery] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, DATABASE_URL: "", POSTGRES_URL: "" } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
serverProc.stdout.on("data", () => {});
const devProc = spawn("bun", ["x", "vite", "dev", "--host", "127.0.0.1", "--port", String(DEV_PORT), "--strictPort"],
  { cwd: SITE_DIR, detached: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, DATABASE_URL: "", POSTGRES_URL: "", OWNER_VIEW_KEY: OWNER_KEY } });
devProc.stderr.on("data", () => {});
devProc.stdout.on("data", () => {});
const killDev = () => { try { process.kill(-devProc.pid, "SIGKILL"); } catch { try { devProc.kill("SIGKILL"); } catch {} } };
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[recovery] dist server never came up"); serverProc.kill("SIGKILL"); killDev(); process.exit(2); }
let rawUp = false;
for (let i = 0; i < 90 && !rawUp; i++) {
  try { const r = await fetch(`${RAW_BASE}/reset-password`); rawUp = r.status < 500; } catch { await sleep(1000); }
}
if (!rawUp) { console.error("[recovery] dev (raw-route) server never came up"); serverProc.kill("SIGKILL"); killDev(); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: BIND_IP } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
tlsProc.stdout.on("data", () => {});
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => {
      const s = connect(443, BIND_IP);
      s.once("connect", () => { s.destroy(); resolve(true); });
      s.once("error", () => resolve(false));
    });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[recovery] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); killDev(); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[recovery] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => {
  try { proc.kill("SIGKILL"); } catch {}
  try { serverProc.kill("SIGKILL"); } catch {}
  try { tlsProc.kill("SIGKILL"); } catch {}
  killDev();
});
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

// HARNESS PREFLIGHT (the driven-journey rule): prove the in-browser
// path reaches THIS tree's build before any step runs.
{
  const expected = process.env.FLOW_EXPECT_BUILD || execFileSync("git", ["-C", SITE_DIR, "rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim();
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await sleep(4000);
  const seen = await evaluate(page, `fetch('/api/health').then(r => r.json()).then(j => j.serverBuild).catch(e => 'ERR:' + e.message)`, true).catch(() => "(eval failed)");
  if (seen !== expected) {
    console.error(`[recovery] LAB COLLISION: in-browser /api/health reports serverBuild=${seen}, expected ${expected} — another crew's front/server holds the path. Aborting.`);
    process.exit(2);
  }
  console.log(`[recovery] preflight: in-browser health serverBuild=${seen} — this tree, this run.`);
}

await step("1", "auth screen stands up; the Forgot door is on the login form from frame one", async () => {
  // A fresh profile first meets the LANGUAGE GATE (the market crew's
  // helper walks it too) — it paints over the auth card a beat after
  // first render, which ate this leg's tab tap twice. Pass it first:
  // English is preselected; Continue is the only way through.
  if (await waitFor(/Choose your language|Found a Colony/i, 120000)) {
    if (/Choose your language/i.test(await bodyText())) {
      if (!(await tapWhenReady("Continue", true))) return fail("language gate would not pass");
      if (!(await waitFor(/Found a Colony|Create Account/i, 60000))) return fail("auth screen never followed the language gate");
    }
  } else return fail("neither the language gate nor the auth screen rendered");
  // SSR text renders before hydration attaches — a tap in that gap is
  // dropped (it cost legs 1–2 on the first full run under load). Tap,
  // wait for the EFFECT, and re-tap once before believing a failure.
  if (!(await tapWhenReady("Log In", true))) return fail("no Log In tab");
  if (!(await waitFor(/Forgot password\?/, 20000))) {
    await tapBtn("Log In", true);
    if (!(await waitFor(/Forgot password\?/, 20000))) {
      await screenshot(page, `${SHOTS}/fail-1-diagnostic.png`).catch(() => {});
      const excerpt = (await bodyText().catch(() => "")).slice(0, 300).replace(/\n/g, " | ");
      return fail(`forgot door missing on the login form — body: ${excerpt}`);
    }
  }
  await screenshot(page, `${SHOTS}/1-login-forgot-door.png`);
  return pass("door present before any account exists");
});

await step("2", "stranger signs up WITH an email — and it lands on the account", async () => {
  if (!(await tapBtn("Sign Up", true))) return fail("no Sign Up tab");
  await sleep(600);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, PLAYER);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PW1);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'email')`, EMAIL);
  await sleep(300);
  if (!(await tapBtn(/Create Account/i))) return fail("no Create Account button");
  // Poll for the account to land (server fn + scrypt under load is not
  // a flat 5 s); a dropped pre-hydration tap gets one re-tap.
  let accounts = null;
  for (let i = 0; i < 15 && !accounts; i++) {
    await sleep(2000);
    accounts = JSON.parse(await readFile(`${SITE_DIR}data/accounts.json`, "utf8").catch(() => "null"));
    if (!accounts && i === 5) await tapBtn(/Create Account/i);
  }
  if (!accounts) return fail("accounts.json never appeared — signup never landed");
  const rec = accounts[PLAYER.toLowerCase()];
  if (!rec) return fail("account not in accounts.json");
  if (rec.email !== EMAIL) return fail(`email on file is ${rec.email}, expected ${EMAIL}`);
  const token = await evaluate(page, `localStorage.getItem('deepspace_session_token')`);
  if (!token) return fail("no session token stored after signup");
  return pass(`email ${EMAIL} on file; session live`);
});
const T1 = await evaluate(page, `localStorage.getItem('deepspace_session_token')`).catch(() => null);

await step("3", "forgot request: the honest no-mail note, and a hashed token in the ledger", async () => {
  await evaluate(page, `localStorage.removeItem('deepspace_session_token'); location.href = ${JSON.stringify(BASE + "/play")}`);
  if (!(await waitFor(/Found a Colony|Log In/i, 60000))) return fail("auth screen did not return after sign-out");
  if (!(await tapWhenReady("Log In", true))) return fail("no Log In tab");
  if (!(await waitFor(/Forgot password\?/, 20000))) { await tapBtn("Log In", true); await waitFor(/Forgot password\?/, 20000); }
  if (!(await tapBtn(/Forgot password/i))) return fail("forgot door would not open");
  if (!(await waitFor(/Send reset link/i, 20000))) { await tapBtn(/Forgot password/i); if (!(await waitFor(/Send reset link/i, 20000))) return fail("forgot panel never opened"); }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, PLAYER);
  if (!(await tapBtn(/Send reset link/i))) return fail("no Send button on the forgot panel");
  if (!(await waitFor(/Reset mail isn't set up/i, 30000))) return fail("the not-configured note never showed");
  const rawLedger = await readFile(`${SITE_DIR}data/password-resets.json`, "utf8");
  const ledger = JSON.parse(rawLedger);
  const mine = Object.values(ledger.tokens).filter((r) => r.accountId === PLAYER.toLowerCase());
  if (mine.length !== 1) return fail(`ledger holds ${mine.length} tokens for the account, expected 1`);
  if (Object.keys(ledger.tokens).some((k) => k.length !== 64)) return fail("a ledger key is not a sha256 hash");
  await screenshot(page, `${SHOTS}/3-forgot-nomail-note.png`);
  return pass("note shown; exactly one hashed token recorded");
});

await step("4", "the reset page spends a real token — new password set", async () => {
  const { raw } = mintScript("token");
  if (!raw) return fail("mint produced no token");
  await page.send("Page.navigate", { url: `${RAW_BASE}/reset-password?token=${raw}` });
  if (!(await waitFor(/Reset your password/i, 30000))) return fail("reset page never rendered");
  await setInput(`document.querySelector('input[name="password"]')`, PW2);
  await setInput(`document.querySelector('input[name="confirm"]')`, PW2);
  if (!(await tapBtn(/Set new password/i))) return fail("no submit on the reset page");
  if (!(await waitFor(/Password changed/i, 30000))) return fail("no success page after the spend");
  await screenshot(page, `${SHOTS}/4-reset-done.png`);
  return pass("token spent on the raw route; success page shown");
});

await step("5", "old password refused; new password walks in", async () => {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  if (!(await waitFor(/Found a Colony|Log In/i, 60000))) return fail("auth screen never returned");
  if (!(await tapWhenReady("Log In", true))) return fail("no Log In tab");
  if (!(await waitFor(/Forgot password\?/, 20000))) { await tapBtn("Log In", true); await waitFor(/Forgot password\?/, 20000); }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, PLAYER);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PW1);
  if (!(await tapSubmitLogin())) return fail("no login submit");
  if (!(await waitFor(/Incorrect password/i, 30000))) return fail("old password was not refused");
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PW2);
  if (!(await tapSubmitLogin())) return fail("no login submit for the new password");
  let token = null;
  for (let i = 0; i < 15 && !token; i++) {
    await sleep(2000);
    token = await evaluate(page, `localStorage.getItem('deepspace_session_token')`).catch(() => null);
  }
  if (!token) return fail("no session after new-password login");
  return pass("old dead, new live");
});

await step("6", "the pre-reset session token is dead", async () => {
  if (!T1) return fail("no pre-reset token was captured");
  await evaluate(page, `localStorage.setItem('deepspace_session_token', ${JSON.stringify(T1)}); location.href = ${JSON.stringify(BASE + "/play")}`);
  if (!(await waitFor(/Found a Colony|Create an account/i, 60000))) return fail("signed-out screen never appeared for the dead token");
  return pass("revoked session lands on the auth screen");
});

let T2 = null;
await step("7", "owner recovery over HTTP: gate closed without the key, reset lands with it", async () => {
  const minted = mintScript("second");
  T2 = minted.token;
  if (!T2) return fail("second account mint failed");
  const noKey = await fetch(`${RAW_BASE}/owner-recover`, { method: "POST", body: JSON.stringify({ account: PLAYER2, newPassword: PW3 }) });
  if (noKey.status !== 404) return fail(`no-key call answered ${noKey.status}, expected 404`);
  const wrongKey = await fetch(`${RAW_BASE}/owner-recover?key=nope`, { method: "POST", body: JSON.stringify({ account: PLAYER2, newPassword: PW3 }) });
  if (wrongKey.status !== 404) return fail(`wrong-key call answered ${wrongKey.status}, expected 404`);
  const good = await fetch(`${RAW_BASE}/owner-recover?key=${OWNER_KEY}`, { method: "POST", body: JSON.stringify({ account: PLAYER2, newPassword: PW3 }) });
  const body = await good.json().catch(() => ({}));
  if (good.status !== 200 || body.ok !== true) return fail(`keyed call answered ${good.status} ${JSON.stringify(body)}`);
  return pass("404 / 404 / 200 — the gate and the deed");
});

await step("8", "second account: new password logs in; its pre-reset session is dead", async () => {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  if (!(await waitFor(/Found a Colony|Log In/i, 60000))) return fail("auth screen never returned");
  await evaluate(page, `localStorage.removeItem('deepspace_session_token'); location.reload()`);
  if (!(await waitFor(/Found a Colony|Log In/i, 60000))) return fail("auth screen never came back");
  if (!(await tapWhenReady("Log In", true))) return fail("no Log In tab");
  if (!(await waitFor(/Forgot password\?/, 20000))) { await tapBtn("Log In", true); await waitFor(/Forgot password\?/, 20000); }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, PLAYER2);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PW3);
  if (!(await tapSubmitLogin())) return fail("no login submit");
  let token = null;
  for (let i = 0; i < 15 && !token; i++) {
    await sleep(2000);
    token = await evaluate(page, `localStorage.getItem('deepspace_session_token')`).catch(() => null);
  }
  if (!token) return fail("owner-reset password did not log in");
  if (!T2) return fail("no pre-reset session was captured for account two");
  await evaluate(page, `localStorage.setItem('deepspace_session_token', ${JSON.stringify(T2)}); location.href = ${JSON.stringify(BASE + "/play")}`);
  if (!(await waitFor(/Found a Colony|Create an account/i, 60000))) return fail("account two's old session was not revoked");
  return pass("owner reset walks in; its old session is dead");
});

console.log(`\n[recovery] ${results.filter((r) => r.status === "PASS").length}/${results.length} legs PASS · page exceptions: ${exceptions.length}`);
if (exceptions.length) console.log("[recovery] exceptions:", exceptions.slice(0, 5));
process.exit(results.every((r) => r.status === "PASS") ? 0 : 1);
