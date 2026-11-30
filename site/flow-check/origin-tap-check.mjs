// MICRO-CHECK — is the Exploration back bar tappable by a REAL touch at
// its natural position (no scrollIntoView games)? In origin-back-check
// run 3 the bar's tap missed after the probe scrolled it to viewport
// centre (hit-test at those coords returned "nothing" — off-viewport),
// and a DOM click had to land the step. This run classifies that miss:
// reuse the SAME profile/account (FLOW_FRESH=0), ride colony → Atlas →
// World → nav Exploration (the page lands at the top by the shell's own
// switch convention), read the bar's natural rect, ONE real touch tap,
// assert the tab walked back to the World.
// Run: cd site && FLOW_FRESH=0 bun flow-check/origin-tap-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4517);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-origin";
const W = 390, H = 844;

await mkdir(SHOTS, { recursive: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, "9556/tcp", "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[ot] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => {
      const s = connect(443, "127.0.0.1");
      s.once("connect", () => { s.destroy(); resolve(true); });
      s.once("error", () => resolve(false));
    });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[ot] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[ot] shell /api/health serverBuild=${shellHealth?.serverBuild ?? "?"}`);
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
await emulate(page, { width: W, height: H, dpr: 2 });
const exceptions = [];
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text || "exception").slice(0, 160));
  }
});
const currentTab = () => evaluate(page, `(() => {
  const cur = document.querySelector('[data-testid="bottom-nav"] [aria-current="page"]');
  return cur ? cur.getAttribute('data-tab') : null;
})()`);
const tapTestId = async (id) => {
  // scrollIntoView first: the bottom nav is a horizontal scroll strip —
  // a slot scrolled off the strip's edge has an off-viewport rect and a
  // touch there lands on nothing (this bit the first micro-run).
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({ block: 'nearest', inline: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};

await page.send("Page.navigate", { url: `${BASE}/play` });
await sleep(6000);
console.log(`[ot] landed on tab: ${await currentTab()}`);
// dismiss any floating cards by their own exits
for (let i = 0; i < 4; i++) {
  const dismissed = await evaluate(page, `(() => {
    const w = document.querySelector('[data-testid="walkthrough-card"]');
    if (w) { const x = w.querySelector('[data-testid="walk-exit"]') || [...w.querySelectorAll('button')].find(b => b.textContent.trim() === '✕'); if (x) { x.click(); return 'walk'; } }
    const d = document.querySelector('[data-testid="debrief-window"]');
    if (d) { const x = [...d.querySelectorAll('button')].find(b => (b.textContent || '').trim() === '✕'); if (x) { x.click(); return 'debrief'; } }
    return null;
  })()`);
  if (!dismissed) break;
  await sleep(900);
}
// colony → world (Atlas) → expeditions (nav): back must read World.
// NO scrollIntoView anywhere in this run's tap path — DOM clicks only,
// so any scroll on screen is the PRODUCT's own behaviour, never the
// probe's (scrollIntoView on fixed chrome under device emulation is
// the suspect for the phantom 1,300px scroll).
const domTapTestId = async (id) => evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return false; e.click(); return true; })()`);
await domTapTestId("atlas-fab");
await sleep(2500);
console.log(`[ot] after Atlas: ${await currentTab()} scrollY=${await evaluate(page, `window.scrollY`)}`);
await domTapTestId("nav-expeditions");
await sleep(2200);
console.log(`[ot] after nav: ${await currentTab()} scrollY=${await evaluate(page, `window.scrollY`)}`);
const bar = await evaluate(page, `(() => {
  const e = document.querySelector('[data-testid="origin-back"]');
  if (!e) return null;
  const r = e.getBoundingClientRect(); // NATURAL rect — no scrolling
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, top: r.top, h: r.height, text: e.textContent.trim(), scrollY: window.scrollY };
})()`);
console.log(`[ot] back bar natural rect: ${JSON.stringify(bar)}`);
if (!bar) { console.log("[ot] FAIL — no back bar"); process.exit(1); }
const hit = await evaluate(page, `(() => { const el = document.elementFromPoint(${Math.round(bar.x)}, ${Math.round(bar.y)}); return el ? (el.tagName + ':' + (el.textContent || '').trim().slice(0, 30)) : 'nothing'; })()`);
console.log(`[ot] hit-test at the bar's centre: ${hit}`);
await screenshot(page, `${SHOTS}/origin-5-tap-target.png`);
await tap(page, bar.x, bar.y);
await sleep(2000);
const after = await currentTab();
console.log(`[ot] after ONE real touch tap on the bar: tab = ${after}`);
console.log(`[ot] exceptions: ${exceptions.length}${exceptions.length ? " — " + exceptions[0] : ""}`);
console.log(after === "world" ? "[ot] VERDICT: the real tap lands — run 3's miss was the probe's scrollIntoView repositioning (probe defect), not the product." : "[ot] VERDICT: the real tap did NOT land — investigate as a product hit problem.");
process.exit(after === "world" ? 0 : 1);
