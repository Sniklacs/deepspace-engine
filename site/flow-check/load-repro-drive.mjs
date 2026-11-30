// LOAD-REPRO DRIVE — the kick-out, in a bottle.
//
// Hans's loop, reproduced deterministically: a returning player's launch
// where ONLY the API path is sick. The document, the bundle and the art
// all load fine; every /_serverFn/ call is failed at the network layer
// for the first seconds of the launch (CDP Fetch.failRequest — a
// transient transport failure, the exact shape of a tunnel hiccup, a
// cold function abort, or a dropped mobile connection at the wrong
// moment). The server NEVER says "signed out" — it says nothing at all.
//
// Buggy build: the boot restore reads the silence as a sign-out verdict,
// deletes the stored token, and dumps the player at the auth surface —
// permanently (the next launch has no token to restore).
// Fixed build: the token survives, the waking surface offers a retry,
// and when the API heals the restore completes into the shell.
//
// Run LOAD_MODE=found first with the same LOAD_PROFILE to seed the
// account. Verdict line: REPRO-KICKOUT or REPRO-SURVIVED.
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";
import { startEgressForwarder } from "./egress-proxy.mjs";

const CHROME = "/home/hatch/.cache/puppeteer/chrome/linux-152.0.7977.75/chrome-linux64/chrome";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-load-stability", import.meta.url).pathname;
const PORT = 4799, CDP_PORT = 9799, BIND = "127.0.0.169";
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const PROFILE = process.env.LOAD_PROFILE || "/home/hatch/workspace/.flow-profile-loadrepro";
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world", DEBUG_WORLD: "true" };

const serverProc = spawn("bun", ["flow-check/serve-dist-sw.mjs", String(PORT)], { cwd: SITE_DIR, env: { ...process.env, ...WORLD_ENV, FLOW_CHDIR_SITE: "1", FLOW_SW_BUILD: "loadstab1" }, stdio: ["ignore", "pipe", "pipe"] });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: BIND, FLOW_TLS_PORT: "443" }, stdio: ["ignore", "pipe", "pipe"] });
await sleep(2500);

const fwd = await startEgressForwarder().catch(() => null);
const args = ["--headless=new", "--no-sandbox", `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${PROFILE}`, "--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage", "--disable-gpu", "--no-zygote", `--host-resolver-rules=MAP ${WORLD_HOST} ${BIND}`, "--ignore-certificate-errors"];
if (fwd) args.push(`--proxy-server=http://127.0.0.1:${fwd.port}`, `--proxy-bypass-list=localhost,127.0.0.1,[::1],${WORLD_HOST}`);
args.push("about:blank");
const proc = spawn(CHROME, args, { stdio: ["ignore", "ignore", "pipe"] });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} if (fwd) fwd.close().catch(() => {}); });
let wsUrl = null;
for (let i = 0; i < 90 && !wsUrl; i++) { try { wsUrl = (await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`)).json()).webSocketDebuggerUrl; } catch { await sleep(500); } }
if (!wsUrl) { console.error("chrome never came up"); process.exit(2); }
const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
await emulate(page, { width: 720, height: 1640, dpr: 2.625 });

// Fail ONLY the API path: every _serverFn request dies in transport.
await page.send("Fetch.enable", { patterns: [{ urlPattern: "*_serverFn*", requestStage: "Request" }] });
let apiDown = true;
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Fetch.requestPaused") {
    const { requestId } = msg.params;
    if (apiDown) page.send("Fetch.failRequest", { requestId, errorReason: "Aborted" }).catch(() => {});
    else page.send("Fetch.continueRequest", { requestId }).catch(() => {});
  }
  if (msg.method === "Page.javascriptDialogOpening") page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
});

const probe = () => evaluate(page, `(() => {
  const t = document.body ? document.body.innerText : "";
  return {
    tok: (localStorage.getItem("deepspace_session_token") || "").length,
    shell: !!document.querySelector('[data-testid="bottom-nav"]'),
    auth: /Create an account/i.test(t) && !!document.querySelector('input[type="password"]'),
    waking: /Waking the Cradle/i.test(t),
    unreachable: /reach the world|Try again/i.test(t),
    head: t.slice(0, 80),
  };
})()`).catch(() => null);

await page.send("Page.navigate", { url: `${BASE}/play` });
console.log("[repro] launched with the API path down; watching up to 60 s (the fixed build's retry ladder needs ~45 s to declare unreachable)…");
let s = null;
for (let i = 0; i < 20; i++) {
  await sleep(3000);
  s = await probe();
  console.log(`  t=${(i + 1) * 3}s tok=${s?.tok} shell=${s?.shell} auth=${s?.auth} waking=${s?.waking} unreachable=${s?.unreachable}`);
  if (s?.auth || s?.shell || s?.unreachable) break;
}
await screenshot(page, `${SHOTS}/repro-api-down.png`).catch(() => {});
const kickedOut = !!s?.auth && s?.tok === 0;
const survived = !s?.auth && (s?.tok ?? 0) > 0;
console.log(kickedOut ? "REPRO-KICKOUT: auth surface + token deleted under a pure transport failure"
  : survived ? "REPRO-SURVIVED: no auth dump; token intact under a pure transport failure"
  : "REPRO-INCONCLUSIVE: " + JSON.stringify(s));

// Heal the API. A surviving build must now find its own way in by its
// OWN door first: if the unreachable surface stands, tap its retry
// button and let the restore re-run — no reload. Only if no door
// stands do we fall back to a plain reload.
apiDown = false;
await page.send("Fetch.disable").catch(() => {});
let s2 = null;
if (!kickedOut) {
  const btn = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="restore-retry"]') || [...document.querySelectorAll('button')].find(x => x.offsetParent && /try again/i.test(x.textContent)); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (btn) {
    await tap(page, btn.x, btn.y);
    console.log("[repro] tapped the retry door (no reload)");
    for (let i = 0; i < 20 && !s2?.shell; i++) { await sleep(3000); s2 = await probe(); }
  }
}
if (!s2?.shell) {
  await page.send("Page.reload", {}).catch(() => {});
  for (let i = 0; i < 20; i++) {
    await sleep(3000);
    s2 = await probe();
    if (s2?.shell) break;
  }
}
console.log(`[repro] after heal + reload: shell=${s2?.shell} tok=${s2?.tok} auth=${s2?.auth}`);
await screenshot(page, `${SHOTS}/repro-after-heal.png`).catch(() => {});
console.log(kickedOut ? "VERDICT: KICK-OUT REPRODUCED" : survived && s2?.shell ? "VERDICT: SURVIVED + RECOVERED" : "VERDICT: INCONCLUSIVE");
process.exit(0);
