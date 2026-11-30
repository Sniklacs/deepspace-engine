// Probe: what stands over the Create Account button on a fresh /play?
import { spawn, execFileSync } from "node:child_process";
import { rm } from "node:fs/promises";
import { connect } from "node:net";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const PORT = 4725;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "x", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-founding-probe";
process.env.FLOW_CDP_PORT = "9811";
await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, "9811/tcp"], { stdio: "ignore" }); } catch {}
await sleep(800);
const busy443 = await new Promise((r) => { const s = connect(443, "127.0.0.1"); s.once("connect", () => { s.destroy(); r(true); }); s.once("error", () => r(false)); });
if (busy443) { console.error("443 busy — another crew's front"); process.exit(3); }
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`http://127.0.0.1:${PORT}/play`); up = r.status < 500; } catch { await sleep(1000); } }
console.log("server up:", up);
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
await sleep(2500);
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
await emulate(page, { width: 720, height: 1640, dpr: 1 });
const T = async (x, y) => { try { await libTap(page, x, y); } catch { await sleep(1000); await libTap(page, x, y); } };
const dump = async (label) => {
  const s = await evaluate(page, `(() => ({
    url: location.href,
    text: (document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 400),
  }))()`).catch((e) => ({ err: String(e).slice(0, 120) }));
  console.log(`--- ${label}:`, JSON.stringify(s));
};
await page.send("Page.navigate", { url: `${BASE}/play` });
await sleep(7000);
await dump("after-navigate");
await screenshot(page, "/tmp/founding-probe-1.png");
// language card?
for (let i = 0; i < 8; i++) {
  const t = await evaluate(page, `document.body.innerText`).catch(() => "");
  if (!/Choose your language/i.test(t || "")) break;
  const cont = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Continue'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  console.log("language card Continue at", JSON.stringify(cont));
  if (cont) await T(cont.x, cont.y);
  await sleep(1500);
}
await dump("after-language");
await screenshot(page, "/tmp/founding-probe-2.png");
const cover = await evaluate(page, `(() => {
  const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /Create Account/i.test(x.textContent));
  if (!b) return { btn: null };
  const r = b.getBoundingClientRect();
  const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  const top = document.elementFromPoint(cx, cy);
  const chain = [];
  let el = top;
  for (let i = 0; i < 6 && el; i++) { chain.push(el.tagName + '.' + (el.className && el.className.baseVal !== undefined ? '' : String(el.className).slice(0, 80)) + ' :: ' + (el.textContent || '').trim().slice(0, 60)); el = el.parentElement; }
  return { btn: { x: cx, y: cy, text: b.textContent.trim().slice(0, 40) }, topChain: chain };
})()`);
console.log("cover:", JSON.stringify(cover, null, 1));
await screenshot(page, "/tmp/founding-probe-3.png");
process.exit(0);
