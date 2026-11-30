// spoke-diag.mjs — time series: is the ground loop / the marker
// pump / rAF itself alive on this bench? Samples marker transforms,
// a page-level rAF counter, document.hidden, pose and fps every 3s,
// then holds W and samples again.
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const PORT = 4797;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-spokediag2";
const W = 412, H = 915, DSF = 2.625;

await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({ password_manager: { enabled: false }, profile: { password_manager_leak_detection: false }, credentials_enable_service: false, autofill: { enabled: false } }));
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("server never came up"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
await sleep(3000);
const health = await (await fetch(`${LOCAL_BASE}/api/health`)).json();
console.log("health:", health.serverBuild);
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
const cleanup = () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} };
process.on("exit", cleanup);
const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
await emulate(page, { width: W, height: H, dpr: DSF });
const USED_DEVICE = { lang: "en", chosen: true, hudScale: 1.3, hudText: 1.2, stickOpacity: 0.5, stickSize: 1.1, stickHome: { x: 0.78, y: 0.62 }, railHome: { x: 0.9, y: 0.97 }, rotSens: 1, autoFire: false, autoRun: false, prologueAutoplay: true };
await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `try { localStorage.setItem("dse.device.v1", ${JSON.stringify(JSON.stringify(USED_DEVICE))}); } catch (e) {}` }).catch(() => {});
const setInput = (selector, value) => evaluate(page, `(() => { const inp = ${selector}; if (!inp) return false; const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value'); p.set.call(inp, ${JSON.stringify(value)}); inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
const testIdPresent = async (id) => !!(await evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false));
await page.send("Page.navigate", { url: `${BASE}/play` });
await sleep(9000);
let t = await evaluate(page, `document.body.innerText`).catch(() => "");
if (/Create an account/i.test(t)) {
  const sw = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /sign in|log in|already/i.test(x.textContent || '')); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (sw) { await tap(page, sw.x, sw.y); await sleep(1500); }
}
await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, "Artfix446233");
await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Fl0w!CrewPass");
await sleep(800);
const pt = await evaluate(page, `(() => { const pw = [...document.querySelectorAll('input')].find(i => i.type === 'password'); if (!pw) return null; const pr = pw.getBoundingClientRect(); const b = [...document.querySelectorAll('button')].filter(x => /log in|sign in/i.test(x.textContent || "")).map(x => ({ x, r: x.getBoundingClientRect() })).find(({ r }) => r.y > pr.y); if (!b) return null; return { x: b.r.x + b.r.width / 2, y: b.r.y + b.r.height / 2 }; })()`).catch(() => null);
if (pt) { await tap(page, pt.x, pt.y); await sleep(6000); }
for (let i = 0; i < 10; i++) { if (!(await testIdPresent("door-prologue-skip").catch(() => false))) break; const s = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="door-prologue-skip"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null); if (s) await tap(page, s.x, s.y).catch(() => {}); await sleep(1500); }
for (let round = 0; round < 24; round++) {
  const d = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]'); if (!e) return null; const r = e.getBoundingClientRect(); const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { self: !!hit && (hit === e || e.contains(hit)) }; })()`).catch(() => null);
  if (d && d.self) break;
  const adv = await evaluate(page, `(() => { const cand = ['[data-testid="walk-next"]', '[data-testid="adjutant-appoint"]', '[data-testid="walk-skip"]']; for (const s of cand) { const e = document.querySelector(s); if (e && e.offsetParent) { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; } } const card = document.querySelector('[data-testid="walkthrough-card"], [data-testid="adjutant-appointment"], [data-testid="adjutant-meet"]'); if (card) { const b = [...card.querySelectorAll('button')].find(x => x.offsetParent && /next|skip|appoint|begin|got it|meet|continue|enter|start|later|dismiss|close/i.test(x.textContent || '')) || [...card.querySelectorAll('button')].find(x => x.offsetParent); if (b) { const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; } } return null; })()`).catch(() => null);
  if (adv) { await tap(page, adv.x, adv.y).catch(() => {}); await sleep(1100); } else await sleep(1500);
}
const nav = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="nav-colony"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
if (nav) { await tap(page, nav.x, nav.y); await sleep(2500); }
await evaluate(page, `document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]')?.click()`).catch(() => {});
for (let i = 0; i < 30 && !(await testIdPresent("home-ground-page")); i++) await sleep(2000);
console.log("on ground:", await testIdPresent("home-ground-page"));
await sleep(4000);
await evaluate(page, `(() => { window.__diagRaf = 0; const tick = () => { window.__diagRaf++; requestAnimationFrame(tick); }; requestAnimationFrame(tick); })()`).catch(() => {});
const dump = async (label) => {
  const info = await evaluate(page, `(() => {
    const out = { m1: null, m2: null, pose: null, fps: null, hidden: document.hidden, raf: window.__diagRaf || 0 };
    for (const n of [1, 2]) {
      const e = document.querySelector('[data-testid="ground-squad-marker-' + n + '"]');
      if (e) out['m' + n] = e.style.transform;
    }
    const c = [...document.querySelectorAll('canvas')].find((x) => x.__ground);
    if (c && c.__ground) { try { const st = c.__ground.seat(); out.pose = st && st.pose ? [st.pose.x, st.pose.z, st.pose.yaw] : null; } catch {} try { out.fps = c.__ground.fps(); } catch {} }
    return out;
  })()`).catch((e) => String(e));
  console.log(label, JSON.stringify(info));
};
for (let i = 0; i < 5; i++) { await dump("t+" + i * 3 + "s"); await sleep(3000); }
await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "w", code: "KeyW" }).catch(() => {});
await sleep(2500);
await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "w", code: "KeyW" }).catch(() => {});
await dump("after W 2.5s");
cleanup();
process.exit(0);
