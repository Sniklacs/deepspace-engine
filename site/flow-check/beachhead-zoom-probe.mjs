// PROBE — which zoom input actually moves the BeachheadView camera?
// Reuses the satellite drive's servers + signed-in profile; tries the
// + button, DOM click, wheel and keyboard in turn, verifying each by
// canvas pixel hash. Captures honest BEFORE mid/close shots with
// whichever input works. Not a gate — a diagnostic + evidence run.
import { spawn, execFileSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { launchChrome, CDP, attachPage, evaluate, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOT_DIR = new URL("../../satshots/", import.meta.url).pathname;
const PHASE = process.env.SAT_PHASE || "before";
const PORT = Number(process.env.FLOW_PORT || 4527);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = (process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-sat") + "-a";

try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(800);
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("server down"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
await sleep(1500);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
const exceptions = [];
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") exceptions.push("exception");
});
await emulate(page, { width: 390, height: 844, dpr: 2 });
await page.send("Page.navigate", { url: `${BASE}/play` });
await sleep(9000);
const inGame = await evaluate(page, `!![...document.querySelectorAll('button')].find(b => b.offsetParent && b.textContent.trim() === 'World')`).catch(() => false);
console.log("[probe] in game:", inGame);
if (!inGame) { console.error("[probe] profile session did not persist — cannot probe"); proc.kill("SIGKILL"); process.exit(3); }
// Dismiss any first-visit card, then open the beachhead.
await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === '✕'); if (b) b.click(); return !!b; })()`);
await sleep(500);
const nav = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="nav-beachhead"]'); if (!e) return null; e.scrollIntoView({inline:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
await tap(page, nav.x, nav.y);
await sleep(3500);
await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === '✕'); if (b) b.click(); return !!b; })()`);
await sleep(800);

const hash = async () => {
  const d = await evaluate(page, `(() => { const c = document.querySelector('[data-testid="beachhead-view"] canvas'); return c ? c.toDataURL('image/png') : null; })()`);
  return d ? createHash("sha1").update(d).digest("hex").slice(0, 10) : null;
};
const save = async (name) => {
  const d = await evaluate(page, `(() => { const c = document.querySelector('[data-testid="beachhead-view"] canvas'); return c ? c.toDataURL('image/png') : null; })()`);
  if (d) await writeFile(`${SHOT_DIR}${PHASE}-phone-${name}.png`, Buffer.from(d.split(",")[1], "base64"));
};
const rect = await evaluate(page, `(() => { const c = document.querySelector('[data-testid="beachhead-view"] canvas'); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
console.log("[probe] canvas rect:", JSON.stringify(rect));
const h0 = await hash();
console.log("[probe] fit hash:", h0);

// Method 1: tap the + button by aria.
const zb = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.getAttribute('aria-label') === 'Zoom in'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2, label: b.getAttribute('aria-label'), text: b.textContent }; })()`);
console.log("[probe] zoom button:", JSON.stringify(zb));
if (zb) { for (let i = 0; i < 4; i++) { await tap(page, zb.x, zb.y); await sleep(350); } }
const h1 = await hash();
console.log("[probe] after +button taps hash:", h1, h1 !== h0 ? "CHANGED" : "same");

// Method 2: DOM click.
if (h1 === h0) {
  await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.getAttribute('aria-label') === 'Zoom in'); if (b) { for (let i = 0; i < 4; i++) b.click(); } return !!b; })()`);
  await sleep(700);
  const h2 = await hash();
  console.log("[probe] after DOM clicks hash:", h2, h2 !== h0 ? "CHANGED" : "same");
  if (h2 !== h0) await save("mid");
} else {
  await save("mid");
}

// Method 3 (if still same): wheel over canvas centre.
let cur = await hash();
if (cur === h0) {
  await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 }).catch(() => {});
  for (let i = 0; i < 6; i++) {
    await page.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: rect.x + rect.w / 2, y: rect.y + rect.h / 2, deltaX: 0, deltaY: -120 }).catch(() => {});
    await sleep(200);
  }
  await sleep(600);
  cur = await hash();
  console.log("[probe] after wheel hash:", cur, cur !== h0 ? "CHANGED" : "same");
  if (cur !== h0) await save("mid");
}

// Push to close with whichever worked (DOM click is idempotent-safe).
await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.getAttribute('aria-label') === 'Zoom in'); if (b) { for (let i = 0; i < 6; i++) b.click(); } return !!b; })()`);
await sleep(700);
const hClose = await hash();
console.log("[probe] close hash:", hClose, hClose !== h0 ? "CHANGED" : "same");
if (hClose !== h0) await save("close");
// Pan at close via touch drag.
await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: rect.x + rect.w / 2, y: rect.y + rect.h / 2, id: 1 }] }).catch(() => {});
for (let i = 1; i <= 8; i++) {
  await page.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: rect.x + rect.w / 2 - i * 14, y: rect.y + rect.h / 2 + i * 10, id: 1 }] }).catch(() => {});
  await sleep(40);
}
await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }).catch(() => {});
await sleep(600);
const hPan = await hash();
console.log("[probe] close-pan hash:", hPan, hPan !== hClose ? "CHANGED" : "same");
if (hPan !== hClose && hClose !== h0) await save("close-pan");
console.log("[probe] exceptions:", exceptions.length);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(0);
