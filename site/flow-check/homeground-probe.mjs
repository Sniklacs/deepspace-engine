// FOCUSED PROBE — why doesn't the home-ground door open on tap?
// Reuses drive4's account + Chrome profile (no wipe). Logs in if the
// session dropped, walks to the Cradle, and interrogates the door:
// what element sits on top of its center, does a DOM click open the
// page, does a CDP tap? Screenshots each stage.
// Run: cd site && FLOW_SKIP_BUILD=1 bun flow-check/homeground-probe.mjs
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-homeground/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4591);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-homeground";
const ACCOUNT = process.env.PROBE_ACCOUNT || "HomeCrew987069";

await mkdir(SHOTS, { recursive: true });
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(2500);
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: 800, height: 1280, dpr: 2 });
const exceptions = [];
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text || "exception").slice(0, 240));
  }
});
const bodyText = () => evaluate(page, `document.body.innerText`);

await page.send("Page.navigate", { url: `${BASE}/play` });
await sleep(12000);
let t = await bodyText();
console.log("[probe] landed; login state:", /Log in|Sign in|Create an account/i.test(t) ? "LOGGED OUT" : "in game (probably)");
if (/Create an account/i.test(t) || /Log in/i.test(t)) {
  // Switch to the login form if the signup form is showing.
  const loginTab = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button, a')].find(x => x.offsetParent && /log in|sign in/i.test(x.textContent || '') && !/create/i.test(x.textContent || '')); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2, text: b.textContent.trim().slice(0,40) }; })()`);
  console.log("[probe] login tab:", JSON.stringify(loginTab));
  if (loginTab) { await tap(page, loginTab.x, loginTab.y); await sleep(1500); }
  const setInput = (selector, value) => evaluate(page, `(() => { const inp = ${selector}; if (!inp) return false; const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value'); p.set.call(inp, ${JSON.stringify(value)}); inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Fl0w!CrewPass");
  await sleep(800);
  const go = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /log in|sign in|enter/i.test(x.textContent || '')); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2, text: b.textContent.trim().slice(0,40) }; })()`);
  console.log("[probe] login submit:", JSON.stringify(go));
  if (go) { await tap(page, go.x, go.y); await sleep(8000); }
  t = await bodyText();
  console.log("[probe] after login attempt, in game:", /World|Cradle/i.test(t));
}
// Road to the Cradle: leave any standing battle, tab-change in.
for (let i = 0; i < 6; i++) {
  const closeBtn = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="battle-scene-close"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
  if (!closeBtn) break;
  await tap(page, closeBtn.x, closeBtn.y);
  await sleep(1200);
}
await evaluate(page, `(() => { const b = document.getElementById('nav-tab-troops'); if (b) b.click(); })()`).catch(() => {});
await sleep(1500);
await evaluate(page, `(() => { const b = document.getElementById('nav-tab-colony'); if (b) b.click(); })()`).catch(() => {});
await sleep(3000);
await screenshot(page, `${SHOTS}/probe-1-cradle.png`);
const doorInfo = await evaluate(page, `(() => {
  const e = document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]');
  if (!e) return { found: false, body: document.body.innerText.slice(0, 300) };
  e.scrollIntoView({ block: 'center' });
  const r = e.getBoundingClientRect();
  const top = document.elementFromPoint(r.x + r.width/2, r.y + r.height/2);
  return {
    found: true,
    testid: e.getAttribute('data-testid'),
    rect: { x: r.x, y: r.y, w: r.width, h: r.height },
    topElement: top ? (top.tagName + '.' + (top.className?.toString?.() || '').slice(0, 60) + ' testid=' + top.getAttribute?.('data-testid')) : null,
    topIsButton: top === e || e.contains(top),
  };
})()`);
console.log("[probe] door:", JSON.stringify(doorInfo, null, 1));
if (doorInfo?.found) {
  // 1) DOM click.
  await evaluate(page, `document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]').click()`);
  await sleep(3000);
  let opened = await evaluate(page, `!!document.querySelector('[data-testid="home-ground-page"]')`);
  console.log("[probe] after DOM click, page open:", opened);
  if (!opened) {
    // 2) CDP tap at the center.
    const r = doorInfo.rect;
    await tap(page, r.x + r.w / 2, r.y + r.h / 2);
    await sleep(3000);
    opened = await evaluate(page, `!!document.querySelector('[data-testid="home-ground-page"]')`);
    console.log("[probe] after CDP tap, page open:", opened);
  }
  if (opened) {
    await sleep(3000);
    const head = await evaluate(page, `(() => { const p = document.querySelector('[data-testid="home-ground-page"]'); const h = p?.querySelector('header'); return { header: (h?.innerText || '').replace(/\\s+/g, ' ').slice(0, 160), ground: !!document.querySelector('[data-testid="ground-view"]'), bodyStart: (p?.innerText || '').slice(0, 200) }; })()`);
    console.log("[probe] page head:", JSON.stringify(head, null, 1));
    await screenshot(page, `${SHOTS}/probe-2-ground.png`);
  }
}
console.log("[probe] exceptions:", exceptions.length, exceptions.slice(0, 3));
process.exit(0);
