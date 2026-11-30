// turret-look-probe — debug: where does the seeded tlcrew login land?
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL(`./shots-turret-look/`, import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4570);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-turret-look-probe";
const USER = "tlcrew";
const PASS = "test1234";

await mkdir(SHOTS, { recursive: true });
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
await sleep(1000);
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, DATABASE_URL: "", POSTGRES_URL: "" } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("server never came up"); process.exit(2); }
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
await emulate(page, { width: 390, height: 844, dpr: 2 });
const bodyText = () => evaluate(page, `document.body.innerText`);

await page.send("Page.navigate", { url: `${BASE}/play` });
await sleep(6000);
await screenshot(page, `${SHOTS}/probe-0-landing.png`);
console.log("=== LANDING TEXT ===\n", (await bodyText()).slice(0, 1200));
// open the login card
for (let i = 0; i < 10; i++) {
  const n = await evaluate(page, `[...document.querySelectorAll('button')].filter(x => x.offsetParent && x.textContent.trim() === 'Log In').length`).catch(() => 0);
  if (n >= 2) break;
  const tabClicked = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Log In'); if (!b) return false; b.click(); return true; })()`).catch(() => false);
  if (tabClicked) await sleep(1200);
  await sleep(800);
}
const filled = await evaluate(page, `(() => {
  const set = (inp, v) => { const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value'); p.set.call(inp, v); inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); };
  const t = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type);
  const pw = [...document.querySelectorAll('input')].find(i => i.type === 'password');
  if (t) set(t, ${JSON.stringify(USER)});
  if (pw) set(pw, ${JSON.stringify(PASS)});
  return { t: !!t, pw: !!pw };
})()`);
console.log("filled", JSON.stringify(filled));
await sleep(500);
await evaluate(page, `(() => { const bs = [...document.querySelectorAll('button')].filter(x => x.offsetParent && x.textContent.trim() === 'Log In'); const el = bs[bs.length - 1]; if (el) el.click(); return bs.length; })()`);
await sleep(6000);
await screenshot(page, `${SHOTS}/probe-1-after-login.png`);
console.log("=== AFTER LOGIN TEXT ===\n", (await bodyText()).slice(0, 2000));
await sleep(3000);
await screenshot(page, `${SHOTS}/probe-2-later.png`);
console.log("=== LATER TEXT ===\n", (await bodyText()).slice(0, 2000));
// settle founding/language if owed
for (let i = 0; i < 20; i++) {
  const t = await bodyText().catch(() => "");
  if (/World/.test(t) && !/Settle on the surveyed ground/i.test(t)) break;
  if (/Choose your language/i.test(t)) {
    const c = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Continue'); if (!b) return false; b.click(); return true; })()`);
    if (c) { await sleep(1500); continue; }
  }
  if (/Settle on the surveyed ground|Found my colony here/i.test(t)) {
    const b = await evaluate(page, `(() => { const el = [...document.querySelectorAll('button')].find(x => x.offsetParent && /Settle on the surveyed ground/i.test(x.textContent)) || [...document.querySelectorAll('button')].find(x => x.offsetParent && /Found my colony here/i.test(x.textContent)); if (!el) return false; el.click(); return true; })()`);
    if (b) { await sleep(2500); continue; }
  }
  await sleep(1000);
}
console.log("=== SETTLED TEXT ===\n", (await bodyText()).slice(0, 1500));
const nav = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="nav-beachhead"]'); if (!e) return null; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
console.log("nav-beachhead:", JSON.stringify(nav));
if (nav) { await tap(page, nav.x, nav.y); await sleep(3000); }
await screenshot(page, `${SHOTS}/probe-3-beachhead.png`);
console.log("=== BEACHHEAD TEXT ===\n", (await bodyText()).slice(0, 2500));
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(0);
