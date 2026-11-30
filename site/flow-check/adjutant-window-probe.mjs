// ADJUTANT WINDOW PROBE — instrumented micro-drive (not a gate).
// Answers two questions the full drive couldn't see:
//  (1) lesson close + badge: state dumps after every micro-step.
//  (2) comms drag: what element sits at the drag start, and which
//      pointer events actually reach the bar (touch vs mouse).
import { spawn } from "node:child_process";
import { rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, emulate, tap as libTap, drag as libDrag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const PORT = 4747;
const LOCAL = `http://127.0.0.1:${PORT}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "x", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-adjutant-probe";
await rm(PROFILE, { recursive: true, force: true });

const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("server never came up"); process.exit(2); }

const { proc, wsUrl } = await launchChrome(PROFILE, {});
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
await emulate(page, { width: 390, height: 844, dpr: 2 });
const T = async (x, y) => { await libTap(page, Math.round(x), Math.round(y)); };
const rectOf = (testid) => evaluate(page, `(() => { const el = document.querySelector('[data-testid="${testid}"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; })()`).catch(() => null);
const tapTestId = async (testid) => { const r = await rectOf(testid); if (!r) { console.log(`  (tap ${testid}: NOT FOUND)`); return false; } await T(r.cx, r.cy); return true; };
const dump = async (tag) => {
  const d = await evaluate(page, `(() => {
    const dock = document.querySelector('[data-testid="guided-battle-card"]');
    const card = document.querySelector('[data-testid="tutorial-card"]');
    let prog = null;
    try { const raw = window.localStorage.getItem('unbound-tutorial-progress'); prog = raw ? JSON.stringify(JSON.parse(raw)).slice(0, 220) : null; } catch {}
    return {
      fold: dock?.getAttribute('data-fold') ?? null,
      dockRect: dock ? (() => { const r = dock.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y)]; })() : null,
      lesson: card?.getAttribute('data-tutorial-lesson') ?? null,
      step: card?.getAttribute('data-tutorial-step') ?? null,
      chip: !!document.querySelector('[data-testid="lesson-card-chip"]'),
      badge: !!document.querySelector('[data-testid="lesson-chip-badge"]'),
      sel: window.__unboundBattleProbe?.ui?.().selectedSquadId ?? 'no-probe',
      prog,
    };
  })()`).catch((e) => ({ err: String(e).slice(0, 100) }));
  console.log(`[dump ${tag}]`, JSON.stringify(d));
};

// gate on landing, stash, battle
await page.send("Page.navigate", { url: `${LOCAL}/` });
await sleep(3000);
for (let i = 0; i < 40; i++) {
  const gate = await evaluate(page, `(() => { const t = document.body.innerText || ''; if (!/Choose your language/i.test(t)) return null; const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Continue'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (!gate) { await sleep(800); continue; }
  await T(gate.x, gate.y); console.log("[probe] gate answered"); await sleep(1800); break;
}
await evaluate(page, `(() => { try { window.sessionStorage.setItem('unbound-door-world', JSON.stringify({ world: 'draconians-world', door: 'battle' })); } catch {} })()`);
await page.send("Page.navigate", { url: `${LOCAL}/play` });
for (let i = 0; i < 60; i++) { const ok = await evaluate(page, `(() => !!document.querySelector('[data-testid="guided-battle-card"]'))()`).catch(() => false); if (ok) break; await sleep(1500); }
await sleep(3000);
await dump("battle-up");

// drag the card like the main drive does
const bar = await rectOf("tutorial-fold-bar");
console.log("[probe] bar rect", JSON.stringify(bar));
await libDrag(page, Math.round(bar.x + 34), Math.round(bar.cy), Math.round(bar.x + 34 + 64), Math.round(bar.cy - 170), 14);
await sleep(800);
await dump("after-drag");

// tutorial-rebuild (Nov 11 2026): "Got it" is gone — page the speech
// with the red Continue until the step changes.
{
  const stepOf = () =>
    evaluate(page, `(() => document.querySelector('[data-testid="tutorial-card"]')?.getAttribute('data-tutorial-step') ?? null)()`).catch(() => null);
  const before = await stepOf();
  for (let i = 0; i < 10; i++) {
    if (await tapTestId("tutorial-demo-play")) await sleep(5000);
    else if (!(await tapTestId("tutorial-continue"))) break;
    await sleep(600);
    if ((await stepOf()) !== before) break;
  }
}
await sleep(1500);
await dump("after-got-it");

await tapTestId("tutorial-fold-close");
await sleep(2000);
await dump("close+2s");
await sleep(4000);
await dump("close+6s");

for (const id of ["hud-squad-A1", "hud-squad-A2"]) {
  await tapTestId(id);
  await sleep(3000);
  await dump(`after-tap-${id}`);
}

// ---- comms drag instrumentation -------------------------------------------
const cbar = await rectOf("comms-bubbles-bar");
console.log("[probe] comms bar rect", JSON.stringify(cbar));
if (cbar) {
  const chain = await evaluate(page, `(() => {
    const x = ${Math.round(cbar.x + 30)}, y = ${Math.round(cbar.cy)};
    const out = [];
    let el = document.elementFromPoint(x, y);
    for (let i = 0; i < 6 && el; i++) { out.push(el.tagName + '.' + String(el.className).slice(0, 44) + '#' + (el.getAttribute?.('data-testid') || '')); el = el.parentElement; }
    return out;
  })()`).catch(() => null);
  console.log("[probe] elementFromPoint chain at drag start:", JSON.stringify(chain));
  await evaluate(page, `(() => {
    const bar = document.querySelector('[data-testid="comms-bubbles-bar"]');
    window.__dragProbe = { down: 0, move: 0, up: 0, cancel: 0, touch: 0, targets: [] };
    for (const [ev, key] of [['pointerdown','down'],['pointermove','move'],['pointerup','up'],['pointercancel','cancel'],['touchstart','touch']]) {
      bar.addEventListener(ev, (e) => { window.__dragProbe[key]++; if (key === 'down') window.__dragProbe.targets.push((e.target.tagName) + '.' + String(e.target.className).slice(0, 30)); }, { passive: true });
    }
    return true;
  })()`);
  await libDrag(page, Math.round(cbar.x + 30), Math.round(cbar.cy), Math.round(cbar.x + 30 - 56), Math.round(cbar.cy + 120), 14);
  await sleep(800);
  const after1 = await evaluate(page, `(() => ({ probe: window.__dragProbe, pos: (() => { try { return window.localStorage.getItem('unbound-fold-pos-comms'); } catch { return 'err'; } })() }))()`).catch(() => null);
  console.log("[probe] after TOUCH drag:", JSON.stringify(after1));
  // mouse drag on the same bar
  await evaluate(page, `(() => { window.__dragProbe = { down: 0, move: 0, up: 0, cancel: 0, touch: 0, targets: [] }; return true; })()`);
  const sx = Math.round(cbar.x + 30), sy = Math.round(cbar.cy);
  await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x: sx, y: sy, button: "left", clickCount: 1 });
  for (let i = 1; i <= 8; i++) { await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: sx - Math.round(56 * i / 8), y: sy + Math.round(120 * i / 8), button: "left" }); await sleep(40); }
  await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: sx - 56, y: sy + 120, button: "left", clickCount: 1 });
  await sleep(800);
  const after2 = await evaluate(page, `(() => ({ probe: window.__dragProbe, pos: (() => { try { return window.localStorage.getItem('unbound-fold-pos-comms'); } catch { return 'err'; } })(), stack: (() => { const s = document.querySelector('[data-testid="comms-bubble-stack"]'); if (!s) return null; const r = s.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y)]; })() }))()`).catch(() => null);
  console.log("[probe] after MOUSE drag:", JSON.stringify(after2));
}
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
process.exit(0);
