// ADJUTANT WINDOW — COMMS STACK PROOF (companion to
// adjutant-window-check.mjs, which proves the lesson card 11/11).
//
// Split out because the combined drive kept dying late: on the
// loaded crew box the renderer wedges after ~8-10 minutes under a
// drive (screenshots start timing out — run 3 and run 5 both), and
// the comms half never got a young renderer. This drive goes
// straight at the comms stack: gate → battle → park the EVE windows
// (they float above the HUD stack by design) → drag / fold / expand
// / close-to-badged-chip / restore, at 390x844 on a local dist build.
import { spawn } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, emulate, tap as libTap, drag as libDrag, screenshot as libShot, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const PORT = 4748;
const LOCAL = `http://127.0.0.1:${PORT}`;
const SHOTS = `${SITE_DIR}flow-check/shots-adjutant-comms`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "x", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-adjutant-comms";
await rm(PROFILE, { recursive: true, force: true });
await mkdir(SHOTS, { recursive: true });

const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL}/play`); up = r.status < 500; } catch { await sleep(1000); } }
console.log(`[comms] local dist server up on ${PORT}`);

const { proc, wsUrl } = await launchChrome(PROFILE, {});
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
const pageErrors = [];
await emulate(page, { width: 390, height: 844, dpr: 2 });
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    pageErrors.push((d.exception?.description || d.text || "exception").slice(0, 200));
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    pageErrors.push(`NATIVE DIALOG (${msg.params.type})`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

let failures = 0;
const check = (name, ok, detail = "") => { console.log(`[${ok ? "PASS" : "FAIL"}] ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) failures++; };
const T = async (x, y) => { await libTap(page, Math.round(x), Math.round(y)); };
const shot = (name) => libShot(page, `${SHOTS}/${name}.png`);
const rectOf = (testid) => evaluate(page, `(() => { const el = document.querySelector('[data-testid="${testid}"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; })()`).catch(() => null);
const exists = (testid) => evaluate(page, `(() => !!document.querySelector('[data-testid="${testid}"]'))()`).catch(() => false);
const tapTestId = async (testid) => { const r = await rectOf(testid); if (!r) return false; await T(r.cx, r.cy); return true; };
const foldOf = (testid) => evaluate(page, `(() => document.querySelector('[data-testid="${testid}"]')?.getAttribute('data-fold') ?? null)()`).catch(() => null);
let wedgeStrikes = 0;
async function probeAlive(section) {
  try { await evaluate(page, "1 + 1"); wedgeStrikes = 0; }
  catch { if (++wedgeStrikes >= 3) { console.error(`[comms] RENDERER WEDGED at ${section} — infrastructure, not a product verdict`); process.exit(3); } }
}
async function waitFold(testid, mode, ms = 20000) {
  const t0 = Date.now(); let n = 0;
  while (Date.now() - t0 < ms) { if ((await foldOf(testid)) === mode) return true; if (++n % 4 === 0) await probeAlive(`waitFold ${testid}`); await sleep(1000); }
  return false;
}
async function waitFor(testid, ms = 60000) {
  const t0 = Date.now(); let n = 0;
  while (Date.now() - t0 < ms) { if (await exists(testid)) return true; if (++n % 4 === 0) await probeAlive(`waitFor ${testid}`); await sleep(1500); }
  return false;
}

// ---------- gate on the landing, world stash, door = battle ----------------
await page.send("Page.navigate", { url: `${LOCAL}/` });
await sleep(3000);
let gateGone = false;
for (let i = 0; i < 40 && !gateGone; i++) {
  gateGone = await evaluate(page, `(() => !/Choose your language/i.test(document.body.innerText || ''))()`).catch(() => false);
  if (gateGone) break;
  const cont = await evaluate(page, `(() => { const t = document.body.innerText || ''; if (!/Choose your language/i.test(t)) return null; const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Continue'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (cont) { await T(cont.x, cont.y); console.log("[comms] language gate answered on the landing"); await sleep(1800); gateGone = true; }
  else await sleep(800);
}
check("language gate answered (or never stood)", gateGone);
await evaluate(page, `(() => { try { window.sessionStorage.setItem('unbound-door-world', JSON.stringify({ world: 'draconians-world', door: 'battle' })); } catch {} })()`);
await page.send("Page.navigate", { url: `${LOCAL}/play` });

check("comms: his greeting bubble stands", await waitFor("comms-adjutant-face", 90000));
await sleep(2500);
// Park whatever floats over the bar (EVE windows ride above the HUD
// stack by house layering; the comms console shares the column).
// Window min buttons are testid'd by window ID (`kind::key`), so find
// each open frame's own − button in the DOM and tap its center.
const parkOnce = async () => {
  const btns = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid^="window-battle-"]')].filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 40; }).map(el => { const b = el.querySelector('[data-testid^="window-min-"]'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }).filter(Boolean))()`).catch(() => []);
  for (const b of btns || []) { await T(b.x, b.y); await sleep(900); }
  return (btns || []).length;
};
for (let i = 0; i < 6; i++) {
  const probe = await evaluate(page, `(() => { const bar = document.querySelector('[data-testid="comms-bubbles-bar"]'); if (!bar) return 'no-bar'; const r = bar.getBoundingClientRect(); const top = document.elementFromPoint(r.x + 30, r.y + r.height / 2); return top && (top === bar || bar.contains(top)) ? 'clear' : 'covered'; })()`).catch(() => "err");
  if (probe !== "covered") break;
  if ((await parkOnce()) === 0) { await tapTestId("rail-tab-comms"); await sleep(1000); }
}
const barClear = await evaluate(page, `(() => { const bar = document.querySelector('[data-testid="comms-bubbles-bar"]'); if (!bar) return false; const r = bar.getBoundingClientRect(); const top = document.elementFromPoint(r.x + 30, r.y + r.height / 2); return !!(top && (top === bar || bar.contains(top))); })()`).catch(() => false);
const stack0 = await rectOf("comms-bubble-stack");
check("comms: stack present, bar hand-reachable once windows are parked", !!stack0 && barClear);
await shot("C1-comms-default");

// ---------- drag by the bar ------------------------------------------------
await probeAlive("comms drag");
const cbar = await rectOf("comms-bubbles-bar");
let stack1 = null;
if (cbar) {
  await libDrag(page, Math.round(cbar.x + 30), Math.round(cbar.cy), Math.round(cbar.x + 30 - 56), Math.round(cbar.cy + 120), 14);
  await sleep(700);
  stack1 = await rectOf("comms-bubble-stack");
}
const commsPos = await evaluate(page, `(() => { try { return JSON.parse(window.localStorage.getItem('unbound-fold-pos-comms') || 'null'); } catch { return null; } })()`).catch(() => null);
check("comms: drag moves the stack and it stays", !!cbar && !!stack1 && !!stack0 && Math.abs(stack1.y - (stack0.y + 120)) < 30 && stack1.x < stack0.x - 20,
  stack1 && stack0 ? `stack (${stack0.x},${stack0.y}) → (${stack1.x},${stack1.y}); persisted pos=${JSON.stringify(commsPos)}` : `bar=${!!cbar} stack=${!!stack1}`);
await shot("C2-comms-dragged");

// ---------- fold / expand ---------------------------------------------------
await tapTestId("comms-bubbles-min");
check("comms: − folds the bubbles away (bar remains)", (await waitFold("comms-bubble-stack", "min")) && (await exists("comms-bubbles-bar")));
await tapTestId("comms-bubbles-expand");
check("comms: ▸ brings the bubbles back", await waitFold("comms-bubble-stack", "open"));

// ---------- close → badged chip → restore -----------------------------------
await tapTestId("comms-bubbles-close");
const chipShown = await waitFold("comms-bubble-stack", "closed");
await sleep(600);
const chipText = await evaluate(page, `(() => document.querySelector('[data-testid="comms-bubbles-chip"]')?.textContent ?? null)()`).catch(() => null);
check("comms: ✕ puts it away — chip stands badged with the unread count", chipShown && chipText !== null && /\d/.test(chipText), `chip count text=${JSON.stringify(chipText)}`);
await shot("C3-comms-chip");
await tapTestId("comms-bubbles-chip");
const stack2 = await rectOf("comms-bubble-stack");
check("comms: chip tap restores the stack where it was dropped", (await waitFold("comms-bubble-stack", "open")) && !!stack2 && !!stack1 && !!stack0 && stack1.y !== stack0.y && Math.abs(stack2.x - stack1.x) < 5 && Math.abs(stack2.y - stack1.y) < 5,
  stack2 && stack1 ? `restored at (${stack2.x},${stack2.y})` : "not restored");
await shot("C4-comms-restored");

check("no page exceptions through the whole drive", pageErrors.length === 0, pageErrors.slice(0, 2).join(" | "));
console.log(`\n[comms] ${failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`}`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
process.exit(failures === 0 ? 0 : 1);
