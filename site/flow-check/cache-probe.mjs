// CACHE PROBE — why does the 688 KB cradle skin cross the wire on every
// launch when its response carries max-age=3600? Drives the SAME profile
// the campaigns used, navigates to /play three times (fresh target,
// fresh target, reload), and prints every response for the skin /
// teaser / narration URLs with its cache source and wire bytes.
import { CDP, attachPage, evaluate, emulate, tap, sleep } from "./lib.mjs";
async function findBtnP(page) { return evaluate(page, `(() => { const b = [...document.querySelectorAll("button")].find(x => x.offsetParent && /skip/i.test(x.textContent)); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null); }
import { spawn } from "node:child_process";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const PORT = 4799, CDP_PORT = 9799, BIND = "127.0.0.169";
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const PROFILE = process.env.LOAD_PROFILE || "/home/hatch/workspace/.flow-profile-loadstab";
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "x", DEBUG_WORLD: "true" };

const serverProc = spawn("bun", ["flow-check/serve-dist-sw.mjs", String(PORT)], { cwd: SITE_DIR, env: { ...process.env, ...WORLD_ENV, FLOW_CHDIR_SITE: "1", FLOW_SW_BUILD: "loadstab1" }, stdio: ["ignore", "pipe", "pipe"] });
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: BIND, FLOW_TLS_PORT: "443" }, stdio: ["ignore", "pipe", "pipe"] });
await sleep(2500);

const CHROME = "/home/hatch/.cache/puppeteer/chrome/linux-152.0.7977.75/chrome-linux64/chrome";
const proc = spawn(CHROME, ["--headless=new", "--no-sandbox", `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${PROFILE}`, "--no-first-run", "--disable-dev-shm-usage", "--disable-gpu", "--no-zygote", `--host-resolver-rules=MAP ${WORLD_HOST} ${BIND}`, "--ignore-certificate-errors", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
let wsUrl = null;
for (let i = 0; i < 60 && !wsUrl; i++) { try { wsUrl = (await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`)).json()).webSocketDebuggerUrl; } catch { await sleep(500); } }
const browser = await CDP.connect(wsUrl);

const WATCH = [/draconians-skin\.webp/, /races-teaser\.webp/, /prologue-narration\.m4a/, /assets\/.*\.js$/];
async function nav(label, reusePage) {
  const page = reusePage || await attachPage(browser, "about:blank");
  const rows = new Map();
  browser.on((msg) => {
    if (msg.sessionId !== page.sessionId) return;
    const p = msg.params || {};
    if (msg.method === "Network.requestWillBeSent") rows.set(p.requestId, { url: p.request.url, from: "?", bytes: 0, status: 0 });
    if (msg.method === "Network.responseReceived") { const r = rows.get(p.requestId); if (r) { r.from = p.response.fromServiceWorker ? "SW" : p.response.fromDiskCache ? "DISK" : p.response.fromPrefetchCache ? "PREFETCH" : "NET"; r.status = p.response.status; } }
    if (msg.method === "Network.loadingFinished") { const r = rows.get(p.requestId); if (r) r.bytes = p.encodedDataLength; }
  });
  await page.send("Network.enable");
  await emulate(page, { width: 720, height: 1640, dpr: 2.625 });
  if (reusePage) await page.send("Page.reload", {});
  else await page.send("Page.navigate", { url: `https://${WORLD_HOST}/play` });
  await sleep(9000); const sk = await findBtnP(page); if (sk) { await tap(page, sk.x, sk.y); } await sleep(9000);
  console.log(`--- ${label}`);
  const state = await evaluate(page, `(document.body.innerText || "").slice(0, 90)`).catch(() => "?");
  console.log("  STATE:", String(state).replace(/\n/g, " | "));
  for (const r of rows.values()) if (!r.url.includes("/assets/")) console.log(`  ${String(r.bytes).padStart(8)} B  ${r.from.padEnd(5)} ${r.status}  ${r.url.slice(-70)}`);
  return page;
}
const p1 = await nav("nav 1 (fresh target)");
const p2 = await nav("nav 2 (fresh target)");
await nav("nav 3 (reload of nav 2's page)", p2);
process.exit(0);
