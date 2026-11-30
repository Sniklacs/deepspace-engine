// DEBUG PROBE — settle the drive-machinery questions against the
// run-10 account (profile + save persist): camera zoom paths, gun
// hit points, tap outcomes. Not a gate — a flashlight.
import { spawn, execFileSync } from "node:child_process";
import { launchChrome, CDP, attachPage, evaluate, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const PORT = 4541;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-turretinfo";
const W = 390, H = 844;

try { execFileSync("fuser", ["-k", `${PORT}/tcp`], { stdio: "ignore" }); } catch {}
await sleep(800);
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
for (let i = 0; i < 30; i++) { try { const r = await fetch(`http://127.0.0.1:${PORT}/play`); if (r.status < 500) break; } catch { await sleep(700); } }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_TLS_BIND: "127.0.0.9" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(1200);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
await emulate(page, { width: W, height: H, dpr: 2 });
const ev = (expr) => evaluate(page, expr).catch((e) => `ERR:${e.message}`);
const probe = (m, ...a) => ev(`(() => { const c = document.querySelector('[data-testid="beachhead-view"] canvas'); if (!c || !c.__bhProbe) return "NOPROBE"; const f = c.__bhProbe[${JSON.stringify(m)}]; return typeof f === "function" ? f(${a.map((x) => JSON.stringify(x)).join(",")}) : "NOFN"; })()`);
const geo = () => ev(`(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.clientWidth > 200 && x.clientHeight > 200); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
const state = async (label) => {
  const s = await ev(`(() => ({
    big: !!document.querySelector('[data-testid="big-bunker"]'),
    gunCard: !!document.querySelector('[data-testid="beachhead-gun-card"]'),
    tcard: !!document.querySelector('[data-testid="turret-card"]'),
    selPanel: (document.body.innerText || "").includes("ORDERS"),
  }))()`);
  console.log(`[state ${label}]`, JSON.stringify(s));
};

await page.send("Page.navigate", { url: `${BASE}/play` });
await sleep(9000);
await state("after load");
// go to the beachhead via the nav testid
await ev(`(() => { const e = document.querySelector('[data-testid="nav-beachhead"]'); if (e) { e.scrollIntoView({inline:"center"}); const r = e.getBoundingClientRect(); window.__nav = { x: r.x + r.width/2, y: r.y + r.height/2 }; } return !!e; })()`);
const nav = await ev(`window.__nav || null`);
if (nav) { await tap(page, nav.x, nav.y); }
await sleep(4000);
await state("beachhead");
console.log("cam:", JSON.stringify(await probe("cam")));
console.log("sectors:", JSON.stringify(await probe("sectors")));
console.log("rings:", JSON.stringify(await probe("rings")));
// find my held bunker from the probe: try the seeded bastion id pattern — read bunker screen for bk-bh-1-3
const B = "bk-bh-1-3";
console.log("bunkerScreen:", JSON.stringify(await probe("bunkerScreen", B)));
for (const k of ["trebuchet", "chaingun", "emp-turret", "rocket-turret"]) {
  console.log(`gunAt ${k}:`, JSON.stringify(await probe("gunAt", B, k)));
}
// 1) Zoom-in button click — does the camera move?
const zc = await ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => x.getAttribute('aria-label') === 'Zoom in'); if (!b) return "NOBTN"; b.click(); return "CLICKED"; })()`);
await sleep(900);
console.log("zoomBtn:", zc, "cam after 1 click:", JSON.stringify(await probe("cam")));
await ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => x.getAttribute('aria-label') === 'Zoom in'); if (b) b.click(); return true; })()`);
await sleep(900);
console.log("cam after 2 clicks:", JSON.stringify(await probe("cam")));
// 2) tap the trebuchet hit point at this zoom
const g = await geo();
const tp = await probe("gunAt", B, "trebuchet");
if (g && Array.isArray(tp)) { await tap(page, g.x + tp[0], g.y + tp[1]); await sleep(1300); }
await state("after trebuchet gun tap @zoom");
// close whatever opened
await ev(`(() => { const e = document.querySelector('[data-testid="big-bunker-close"], [data-testid="beachhead-gun-close"]'); if (e) e.click(); return !!e; })()`);
await sleep(1200);
// 3) tap the bunker body
const bp = await probe("bunkerScreen", B);
if (g && Array.isArray(bp)) { await tap(page, g.x + bp[0], g.y + bp[1]); await sleep(1300); }
await state("after bunker body tap");
console.log("cam end:", JSON.stringify(await probe("cam")));
process.exit(0);
