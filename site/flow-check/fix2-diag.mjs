// fix2-diag.mjs — convict the ground-entry wedge: fresh record vs
// the USED seed, sampling renderer responsiveness + the rail rect.
import { spawn } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const OUT = `/home/hatch/workspace/goals/deepspace-engine-game-code/files/ground-art-fix-2026-11-08/fix2`;
const PORT = Number(process.env.FLOW_PORT || 4793);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "x", DEBUG_WORLD: "true" };
const SEED = process.env.DIAG_SEED === "1";
const PROFILE = `/home/hatch/workspace/.flow-profile-fix2-diag${SEED ? "-seed" : "-fresh"}`;

await rm(PROFILE, { recursive: true, force: true });
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({ password_manager: { enabled: false }, credentials_enable_service: false, autofill: { enabled: false } }));
await mkdir(OUT, { recursive: true });
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 30 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("server never up"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
await sleep(2500);
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: 412, height: 915, dpr: 2.625 });
if (SEED) {
  const USED_DEVICE = { lang: "en", chosen: true, hudScale: 1.3, hudText: 1.2, stickOpacity: 0.5, stickSize: 1.1, stickHome: { x: 0.78, y: 0.62 }, railHome: { x: 0.9, y: 0.97 }, rotSens: 1, autoFire: false, autoRun: false, prologueAutoplay: true };
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `try { localStorage.setItem("dse.device.v1", ${JSON.stringify(JSON.stringify(USED_DEVICE))}); } catch (e) {}` }).catch(() => {});
}
console.log(`[diag] seed=${SEED} — navigating`);
await page.send("Page.navigate", { url: `${BASE}/play` });
const ev = async (expr, ms = 8000) => {
  const t0 = Date.now();
  try {
    const r = await Promise.race([evaluate(page, expr), sleep(ms).then(() => "TIMEOUT")]);
    return { dt: Date.now() - t0, r };
  } catch (e) { return { dt: Date.now() - t0, r: `ERR ${String(e.message || e).slice(0, 80)}` }; }
};
// sign in
await sleep(6000);
await ev(`(() => { const sw = [...document.querySelectorAll('button')].find(x => /sign in|log in/i.test(x.textContent||'') && x.offsetParent); if (sw) sw.click(); return !!sw; })()`);
await sleep(1500);
await ev(`(() => { const set = (i, v) => { if (!i) return; const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(i), 'value'); p.set.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }; set([...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type), "Artfix446233"); set([...document.querySelectorAll('input')].find(i => i.type === 'password'), "Fl0w!CrewPass"); return true; })()`);
await sleep(800);
const pt = await ev(`(() => { const pw = [...document.querySelectorAll('input')].find(i => i.type === 'password'); if (!pw) return null; const pr = pw.getBoundingClientRect(); const b = [...document.querySelectorAll('button')].filter(x => /log in|sign in/i.test(x.textContent || "")).map(x => ({ x, r: x.getBoundingClientRect() })).find(({ r }) => r.y > pr.y); return b ? { x: b.r.x + b.r.width / 2, y: b.r.y + b.r.height / 2 } : null; })()`);
if (pt.r && pt.r.x) await tap(page, pt.r.x, pt.r.y).catch(() => {});
await sleep(7000);
console.log("[diag] after login:", JSON.stringify(await ev(`!!document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="nav-colony"]')`)));
// walk cards + enter ground
for (let i = 0; i < 10; i++) {
  const c = await ev(`(() => { const e = document.querySelector('[data-testid="walk-next"]'); if (!e) return false; e.click(); return true; })()`, 4000);
  if (!c.r) break;
  await sleep(800);
}
await ev(`document.querySelector('[data-testid="adjutant-appoint"]')?.click()`);
const nav = await ev(`(() => { const e = document.querySelector('[data-testid="nav-colony"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
if (nav.r && nav.r.x) { await tap(page, nav.r.x, nav.r.y).catch(() => {}); await sleep(3000); }
const door = await ev(`(() => { const e = document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
console.log("[diag] door:", JSON.stringify(door));
if (door.r && door.r.x) await tap(page, door.r.x, door.r.y).catch(() => {});
// sample responsiveness + rail geometry for 40 s
for (let i = 0; i < 10; i++) {
  await sleep(4000);
  const s = await ev(`(() => { const rail = document.querySelector('[data-testid="ground-rail"]'); const g = document.querySelector('[data-testid="ground-view"]'); const r = rail?.getBoundingClientRect(); return { ground: !!g, rail: r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null, left: rail ? rail.style.left : null, top: rail ? rail.style.top : null, t: Math.round(performance.now()) }; })()`, 6000);
  console.log(`[diag] t+${(i + 1) * 4}s`, JSON.stringify(s));
  if (i === 4) await screenshot(page, `${OUT}/diag-${SEED ? "seed" : "fresh"}-mid.png`).catch(() => {});
}
await screenshot(page, `${OUT}/diag-${SEED ? "seed" : "fresh"}-end.png`).catch(() => {});
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(0);
