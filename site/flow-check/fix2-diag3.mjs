// fix2-diag2.mjs — ride the drive's own profile; watch the ground
// entry live: responsiveness + rail geometry every 3 s.
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const OUT = `/home/hatch/workspace/goals/deepspace-engine-game-code/files/ground-art-fix-2026-11-08/fix2`;
const PORT = 4793;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "x", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-fix2-ev";

await mkdir(OUT, { recursive: true });
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 30 && !up; i++) { try { const r = await fetch(`http://127.0.0.1:${PORT}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("server never up"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
await sleep(2500);
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await page.send("Inspector.enable").catch(() => {});
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Inspector.targetCrashed") console.log("[d2] EVENT targetCrashed", JSON.stringify(msg.params).slice(0, 200));
  if (msg.method === "Page.frameNavigated") console.log("[d2] EVENT frameNavigated", (msg.params.frame.url || "").slice(0, 90));
  if (msg.method === "Inspector.detached") console.log("[d2] EVENT detached", JSON.stringify(msg.params).slice(0, 120));
});
await emulate(page, { width: 412, height: 915, dpr: 2.625 });
const ev = async (expr, ms = 9000) => {
  const t0 = Date.now();
  try {
    const r = await Promise.race([evaluate(page, expr), sleep(ms).then(() => "TIMEOUT")]);
    return { dt: Date.now() - t0, r };
  } catch (e) { return { dt: Date.now() - t0, r: `ERR ${String(e.message || e).slice(0, 90)}` }; }
};
await page.send("Page.navigate", { url: `${BASE}/play` });
await sleep(9000);
const signedIn = await ev(`!!document.querySelector('[data-testid="nav-colony"], [data-testid="cradle-home-ground-door"]')`);
if (!signedIn.r) {
  await ev(`(() => { const sw = [...document.querySelectorAll('button')].find(x => /sign in|log in|already/i.test(x.textContent || '') && x.offsetParent); if (sw) { sw.click(); return true; } return false; })()`);
  await sleep(1500);
  await ev(`(() => { const set = (i, v) => { if (!i) return; const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(i), 'value'); p.set.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }; set([...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type), "Artfix446233"); set([...document.querySelectorAll('input')].find(i => i.type === 'password'), "Fl0w!CrewPass"); return true; })()`);
  await sleep(800);
  const pt = await ev(`(() => { const pw = [...document.querySelectorAll('input')].find(i => i.type === 'password'); if (!pw) return null; const pr = pw.getBoundingClientRect(); const b = [...document.querySelectorAll('button')].filter(x => /log in|sign in/i.test(x.textContent || "")).map(x => ({ x, r: x.getBoundingClientRect() })).find(({ r }) => r.y > pr.y); return b ? { x: b.r.x + b.r.width / 2, y: b.r.y + b.r.height / 2 } : null; })()`);
  if (pt.r && pt.r.x) await tap(page, pt.r.x, pt.r.y).catch(() => {});
  await sleep(7000);
  console.log("[d2] post-login:", JSON.stringify(await ev(`!!document.querySelector('[data-testid="nav-colony"], [data-testid="cradle-home-ground-door"]')`)));
}
await sleep(9000);
console.log("[d2] landed:", JSON.stringify(await ev(`({ ids: [...document.querySelectorAll('[data-testid]')].map(e => e.getAttribute('data-testid')).slice(0, 18).join(','), text: document.body.innerText.slice(0, 120) })`)));
await screenshot(page, `${OUT}/d2-landed.png`).catch(() => {});
// whatever stands (cards, appointment, prologue skip) — walk it
for (let i = 0; i < 16; i++) {
  const a = await ev(`(() => {
    const click = (sel) => { const e = document.querySelector(sel); if (!e) return false; e.click(); return true; };
    if (click('[data-testid="walk-next"]')) return 'walk-next';
    if (click('[data-testid="adjutant-appoint"]')) return 'appoint';
    if (click('[data-testid="prologue-skip"]')) return 'prologue-skip';
    const skip = [...document.querySelectorAll('button')].find(x => /skip/i.test(x.textContent || '') && x.offsetParent);
    if (skip) { skip.click(); return 'skip-btn'; }
    return null;
  })()`, 5000);
  if (!a.r) break;
  console.log("[d2] walked:", a.r);
  await sleep(1200);
}
const nav = await ev(`(() => { const e = document.querySelector('[data-testid="nav-colony"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
if (nav.r && nav.r.x) { await tap(page, nav.r.x, nav.r.y).catch(() => {}); await sleep(3000); }
const door = await ev(`(() => { const e = document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
console.log("[d2] door:", JSON.stringify(door));
await screenshot(page, `${OUT}/d2-predoor.png`).catch(() => {});
if (door.r && door.r.x) { await ev(`document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]')?.click()`); console.log("[d2] door DOM-clicked"); }
for (let i = 0; i < 40; i++) {
  await sleep(3000);
  const s = await ev(`(() => { const rail = document.querySelector('[data-testid="ground-rail"]'); const g = document.querySelector('[data-testid="ground-view"]'); const r = rail?.getBoundingClientRect(); return { ground: !!g, rail: r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null }; })()`, 7000);
  console.log(`[d2] t+${(i + 1) * 3}s`, JSON.stringify(s));
  if (s.r && s.r.ground) { await screenshot(page, `${OUT}/d2-ground.png`).catch(() => {}); break; }
}
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(0);
