// ============================================================================
// ADJUTANT WINDOW CHECK — the folding-window fix, driven (Nov 2 2026).
//
// Owner, stranger run #2: "Make the adjutant['s] folding window, please.
// I can't move him, and I can't size them down, I can't minimize them.
// I need him to be able to be removed." This drive walks the pre-account
// guided battle (the door road, stash seeded exactly as a landing claim
// writes it) at 390×844 on the LOCAL build and proves, on the real
// surfaces:
//
//   LESSON CARD — (1) default frame · (2) dragged by its chrome bar to
//   a new position, stays there · (3) − folds it to the chip · chip tap
//   restores it AT the dragged position · "Got it" advances the lesson
//   · (4) ✕ puts it away — chip home at the corner, field unobstructed
//   · a squad tap (the lesson's own do-step) advances the lesson UNDER
//   the closed card and the chip BADGES · (5) chip tap reopens at
//   Lesson 2, position kept.
//
//   COMMS STACK — his greeting bubble stands from battle start · the
//   bar drags the stack · − folds to the bar · ▸ reopens · ✕ puts it
//   away to its chip (unread count = the badge) · chip tap restores it
//   at the dragged position.
//
// Run: cd site && FLOW_CDP_PORT=9571 bun flow-check/adjutant-window-check.mjs
// ============================================================================
import { spawn } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, drag as libDrag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-adjutant-window/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4747);
const LOCAL = `http://127.0.0.1:${PORT}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-adjutant-window";
const W = 390, H = 844;

const results = [];
const exceptions = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[${ok ? "PASS" : "FAIL"}] ${name}${detail ? ` — ${detail}` : ""}`);
}
async function shot(page, name) {
  await screenshot(page, `${SHOTS}${name}.png`).catch((e) => console.log(`[shot] ${name} failed: ${e.message}`));
}

await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });

// ---------- boot: local dist server (own port, never another crew's) -------
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[adjwin] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
console.log("[adjwin] local dist server up on", PORT);

const { proc, wsUrl } = await launchChrome(PROFILE, {});
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
await emulate(page, { width: W, height: H, dpr: 2 });
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200));
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    exceptions.push(`NATIVE DIALOG (${msg.params.type})`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

const T = async (x, y) => { await libTap(page, Math.round(x), Math.round(y)); };
/** Tap a testid's center if it exists; false (no crash) when absent. */
const tapTestId = async (testid) => {
  const r = await rectOf(testid);
  if (!r) return false;
  await T(r.cx, r.cy);
  return true;
};
/** Page the lesson card forward (tutorial-rebuild, Nov 11 2026: the old
 *  one-press "Got it" is gone — the big red Continue pages the speech in
 *  chunks, and a demo step's "Show me" performs it). Clicks until the
 *  card's step changes; returns whether it advanced. */
const pageCardForward = async () => {
  const stepOf = () =>
    evaluate(page, `(() => document.querySelector('[data-testid="tutorial-card"]')?.getAttribute('data-tutorial-step') ?? null)()`).catch(() => null);
  const before = await stepOf();
  for (let i = 0; i < 10; i++) {
    if (await tapTestId("tutorial-demo-play")) await sleep(5000);
    else if (!(await tapTestId("tutorial-continue"))) break;
    await sleep(600);
    if ((await stepOf()) !== before) return true;
  }
  return (await stepOf()) !== before;
};
/** The drag's ground truth: the position the drop persisted. */
const savedPos = (key) => evaluate(page, `(() => { try { const raw = window.localStorage.getItem('unbound-fold-pos-${key}'); return raw ? JSON.parse(raw) : null; } catch { return null; } })()`).catch(() => null);
const rectOf = (testid) => evaluate(page, `(() => { const el = document.querySelector('[data-testid="${testid}"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; })()`).catch(() => null);
const centerOf = async (testid) => { const r = await rectOf(testid); return r ? { x: r.cx, y: r.cy } : null; };
const foldOf = (testid) => evaluate(page, `(() => document.querySelector('[data-testid="${testid}"]')?.getAttribute('data-fold') ?? null)()`).catch(() => null);
/** Renderer watchdog: on a loaded box a wedged renderer turns every
 *  helper into a 25 s timeout and a 20-minute corpse of a drive (run
 *  3). Three consecutive dead probes abort the drive as WEDGED —
 *  an infrastructure verdict, never a product one. */
let wedgeStrikes = 0;
async function probeAlive(section) {
  try {
    await evaluate(page, "1 + 1");
    wedgeStrikes = 0;
  } catch {
    wedgeStrikes += 1;
    if (wedgeStrikes >= 3) {
      console.error(`[adjwin] RENDERER WEDGED at ${section} — aborting (infrastructure, not a product verdict)`);
      try { proc.kill("SIGKILL"); } catch {}
      try { serverProc.kill("SIGKILL"); } catch {}
      process.exit(3);
    }
  }
}
/** Poll a panel's fold mode — renders lag seconds behind taps on a loaded box. */
async function waitFold(testid, mode, ms = 20000) {
  const t0 = Date.now();
  let n = 0;
  while (Date.now() - t0 < ms) { if ((await foldOf(testid)) === mode) return true; if (++n % 4 === 0) await probeAlive(`waitFold ${testid}`); await sleep(1000); }
  return false;
}
const exists = (testid) => evaluate(page, `(() => !!document.querySelector('[data-testid="${testid}"]'))()`).catch(() => false);
async function waitFor(testid, ms = 90000) {
  const t0 = Date.now();
  let n = 0;
  while (Date.now() - t0 < ms) { if (await exists(testid)) return true; if (++n % 4 === 0) await probeAlive(`waitFor ${testid}`); await sleep(1500); }
  return false;
}

// ---------- enter the door battle (stash = exactly what a claim writes) ----
await page.send("Page.navigate", { url: `${LOCAL}/` });
await sleep(3000);
// GATE ZERO (fresh profile): the "Choose your language" sheet stands
// over everything until answered. It is answered ON THE LANDING, as a
// player meets it — drives 1–2 tried answering it over the mounted
// battle at /play, where the scene's layers sit between the tap and
// the sheet, and every later gesture fought it.
let gateAnswered = false;
for (let i = 0; i < 40 && !gateAnswered; i++) {
  const gate = await evaluate(page, `(() => {
    const t = document.body.innerText || '';
    if (!/Choose your language/i.test(t)) return null;
    const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Continue');
    if (!b) return null;
    const r = b.getBoundingClientRect();
    const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return top && (top === b || b.contains(top)) ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
  })()`).catch(() => null);
  if (!gate) { await sleep(800); continue; }
  const en = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /^English/i.test(x.textContent.trim())); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (en) { await T(en.x, en.y); await sleep(500); }
  await T(gate.x, gate.y);
  gateAnswered = true;
  console.log("[adjwin] language gate answered on the landing");
  await sleep(2000);
}
check("language gate answered (or never stood)", gateAnswered || !(await evaluate(page, `(() => /Choose your language/i.test(document.body.innerText || ''))()`).catch(() => false)));
await evaluate(page, `(() => { try { window.sessionStorage.setItem('unbound-door-world', JSON.stringify({ world: 'draconians-world', door: 'battle' })); return true; } catch { return false; } })()`);
await page.send("Page.navigate", { url: `${LOCAL}/play` });
check("guided battle mounts (lesson card stands)", await waitFor("guided-battle-card", 120000));
await sleep(3000);
// Fallback sweep: if the gate still stands over the battle (it can
// mount with the /play shell on some paths), answer it here too and
// verify it is gone before any gesture is trusted.
if (await evaluate(page, `(() => /Choose your language/i.test(document.body.innerText || ''))()`).catch(() => false)) {
  const en = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /^English/i.test(x.textContent.trim())); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (en) { await T(en.x, en.y); await sleep(500); }
  const cont = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Continue'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (cont) { await T(cont.x, cont.y); await sleep(2000); }
  const still = await evaluate(page, `(() => /Choose your language/i.test(document.body.innerText || ''))()`).catch(() => false);
  check("language gate cleared from over the battle", !still);
}

// If a battle window covers the card's bar, park it by its rail tab —
// the same move a player makes (the card must be hand-reachable).
async function ensureCardReachable() {
  for (let i = 0; i < 3; i++) {
    const probe = await evaluate(page, `(() => { const bar = document.querySelector('[data-testid="tutorial-fold-bar"]'); if (!bar) return 'no-bar'; const r = bar.getBoundingClientRect(); const top = document.elementFromPoint(r.x + 30, r.y + r.height / 2); return top && (top === bar || bar.contains(top)) ? 'clear' : 'covered'; })()`).catch(() => "err");
    if (probe === "clear" || probe === "no-bar") return probe === "clear";
    const rail = await centerOf("rail-tab-squads");
    if (!rail) return false;
    await T(rail.x, rail.y);
    await sleep(1200);
  }
  return false;
}

// ============================ LESSON CARD ===================================
const bar0 = await rectOf("tutorial-fold-bar");
check("lesson card: fold chrome bar present", !!bar0);
check("lesson card: his face is the speaker", await exists("tutorial-adjutant-speaker"));
check("lesson card reachable (windows parked if needed)", await ensureCardReachable());
await shot(page, "01-card-default");
const dock0 = await rectOf("guided-battle-card");

// --- drag by the chrome bar ---
const bar = await rectOf("tutorial-fold-bar");
if (!bar) { check("lesson card: drag (bar vanished)", false); process.exit(1); }
await libDrag(page, Math.round(bar.x + 34), Math.round(bar.cy), Math.round(bar.x + 34 + 64), Math.round(bar.cy - 170), 14);
await sleep(700);
const dock1 = await rectOf("guided-battle-card");
const lessonPos = await savedPos("lesson");
// Expected x: the drag clamp stops the card's right edge flush with
// the field (its ✕ must never leave the screen) — min(start+64, W-w).
const expX = Math.min(dock0.x + 64, W - dock0.w);
check("lesson card: drag moves it and it STAYS", !!dock1 && Math.abs(dock1.y - (dock0.y - 170)) < 26 && Math.abs(dock1.x - expX) < 8,
  dock1 ? `dock (${dock0.x},${dock0.y}) → (${dock1.x},${dock1.y}) expected x≈${Math.round(expX)}; persisted pos=${JSON.stringify(lessonPos)}` : "dock gone");
await shot(page, "02-card-dragged");

// --- minimize to the chip ---
await tapTestId("tutorial-fold-min");
check("lesson card: − folds it to the chip", (await waitFold("guided-battle-card", "min")) && (await exists("lesson-card-chip")) && !(await exists("tutorial-card")));
await shot(page, "03-card-chip");

// --- chip tap restores, at the dragged position ---
await tapTestId("lesson-card-chip");
await sleep(700);
const dock2 = await rectOf("guided-battle-card");
check("lesson card: chip tap restores it where it was dropped", !!dock2 && Math.abs(dock2.x - dock1.x) < 4 && Math.abs(dock2.y - dock1.y) < 4 && (await exists("tutorial-card")),
  dock2 ? `restored at (${dock2.x},${dock2.y})` : "not restored");

// --- advance the read step, then CLOSE ---
check("lesson card: read step pages via the red Continue and advances", await pageCardForward());
await sleep(1200);
await tapTestId("tutorial-fold-close");
check("lesson card: ✕ puts it away (chip home, card gone)", (await waitFold("guided-battle-card", "closed")) && (await exists("lesson-card-chip")) && !(await exists("tutorial-card")));
await shot(page, "04-card-closed");

// --- the lesson continues UNDER the closed card: do its step (tap a squad) --
// The observer's "squad" event fires on a selection CHANGE, and the
// scene's standing selection is not visible from out here — so tap
// rows one at a time (each tap selects that row; at most one row can
// already be selected, so a change is guaranteed by the second tap),
// polling the chip's badge between taps.
let badged = false;
for (let attempt = 0; attempt < 5 && !badged; attempt++) {
  const row = await evaluate(page, `(() => {
    const rows = [...document.querySelectorAll('[data-testid^="hud-squad-"]')].filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
    const b = rows[${attempt} % Math.max(rows.length, 1)] || rows[0];
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, id: b.getAttribute('data-testid'), n: rows.length };
  })()`).catch(() => null);
  if (row) {
    await T(row.x, row.y);
    console.log(`[adjwin] tapped squad row ${row.id} (${row.n} rows visible)`);
  } else {
    await tapTestId("rail-tab-squads");
    await sleep(1500);
  }
  for (let i = 0; i < 8 && !badged; i++) { badged = await exists("lesson-chip-badge"); if (!badged) await sleep(1000); }
}
check("lesson card: the step advanced underneath and the chip BADGED", badged);
await shot(page, "05-chip-badged");

// --- reopen: Lesson 2, position kept ---
await tapTestId("lesson-card-chip");
await sleep(900);
const lessonNow = await evaluate(page, `(() => document.querySelector('[data-testid="tutorial-card"]')?.getAttribute('data-tutorial-lesson') ?? null)()`).catch(() => null);
const dock3 = await rectOf("guided-battle-card");
check("lesson card: reopening lands on the advanced lesson, position kept", lessonNow === "tap-move" && !!dock3 && Math.abs(dock3.x - dock1.x) < 4 && Math.abs(dock3.y - dock1.y) < 4,
  `lesson=${lessonNow}, dock=(${dock3?.x},${dock3?.y}) vs dropped (${dock1.x},${dock1.y})`);
await shot(page, "05b-card-reopened");

// ============================ COMMS STACK ===================================
check("comms: his greeting bubble stands", await waitFor("comms-adjutant-face", 60000));
// The battle's EVE windows float ABOVE the HUD stack (house layering)
// and the comms console shares its column — park whatever stands over
// the bubbles' bar, by the same rail tabs a player uses, until the
// bar is hand-reachable. (The instrumented probe found the Squads
// window's quickpick sitting exactly on the drag start.)
for (let i = 0; i < 6; i++) {
  const probe = await evaluate(page, `(() => { const bar = document.querySelector('[data-testid="comms-bubbles-bar"]'); if (!bar) return 'no-bar'; const r = bar.getBoundingClientRect(); const top = document.elementFromPoint(r.x + 30, r.y + r.height / 2); return top && (top === bar || bar.contains(top)) ? 'clear' : 'covered'; })()`).catch(() => "err");
  if (probe !== "covered") break;
  const btns = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid^="window-battle-"]')].filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 40; }).map(el => { const b = el.querySelector('[data-testid^="window-min-"]'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }).filter(Boolean))()`).catch(() => []);
  let tapped = false;
  for (const b of btns || []) { await T(b.x, b.y); tapped = true; await sleep(1000); }
  if (!tapped) { await tapTestId("rail-tab-comms"); await sleep(1000); }
}
const stack0 = await rectOf("comms-bubble-stack");
check("comms: stack present with its bar", !!stack0 && (await exists("comms-bubbles-bar")));
await shot(page, "06-comms-default");

// --- drag the stack by its bar ---
await probeAlive("comms drag");
const cbar = await rectOf("comms-bubbles-bar");
let stack1 = null;
if (cbar) {
  await libDrag(page, Math.round(cbar.x + 30), Math.round(cbar.cy), Math.round(cbar.x + 30 - 56), Math.round(cbar.cy + 120), 14);
  await sleep(700);
  stack1 = await rectOf("comms-bubble-stack");
}
const commsPos = await savedPos("comms");
check("comms: drag moves the stack and it stays", !!cbar && !!stack1 && !!stack0 && Math.abs(stack1.y - (stack0.y + 120)) < 30 && stack1.x < stack0.x - 20,
  stack1 && stack0 ? `stack (${stack0.x},${stack0.y}) → (${stack1.x},${stack1.y}); persisted pos=${JSON.stringify(commsPos)}` : `bar=${!!cbar} stack=${!!stack1}`);
await shot(page, "07-comms-dragged");

// --- fold to the bar, reopen ---
await tapTestId("comms-bubbles-min");
check("comms: − folds the bubbles away (bar remains)", (await waitFold("comms-bubble-stack", "min")) && !(await exists("comms-adjutant-face")) && (await exists("comms-bubbles-bar")));
await shot(page, "08-comms-folded");
await tapTestId("comms-bubbles-expand");
check("comms: ▸ brings the bubbles back", (await waitFold("comms-bubble-stack", "open")) && (await exists("comms-adjutant-face")));

// --- close to the chip; the unread count is its badge ---
await tapTestId("comms-bubbles-close");
await waitFold("comms-bubble-stack", "closed");
const chipCount = await evaluate(page, `(() => document.querySelector('[data-testid="comms-bubbles-chip"] [data-testid="comms-unread-badge"]')?.textContent ?? null)()`).catch(() => null);
check("comms: ✕ puts it away — chip stands badged with the unread count", (await foldOf("comms-bubble-stack")) === "closed" && (await exists("comms-bubbles-chip")) && Number(chipCount) >= 1,
  `chip count=${chipCount}`);
await shot(page, "09-comms-chip");

// --- chip tap restores, at the dragged position ---
await tapTestId("comms-bubbles-chip");
await sleep(700);
const stack2 = await rectOf("comms-bubble-stack");
check("comms: chip tap restores the stack where it was dropped", (await waitFold("comms-bubble-stack", "open")) && !!stack2 && !!stack1 && Math.abs(stack2.x - stack1.x) < 5 && Math.abs(stack2.y - stack1.y) < 5,
  stack2 ? `restored at (${stack2.x},${stack2.y})` : "not restored");
await shot(page, "10-comms-restored");

// ============================ VERDICT =======================================
check("no page exceptions through the whole drive", exceptions.length === 0, exceptions.slice(0, 3).join(" | "));
const failed = results.filter((r) => !r.ok);
console.log(`\n[adjwin] ${results.length - failed.length}/${results.length} checks passed${failed.length ? ` — FAILED: ${failed.map((f) => f.name).join("; ")}` : ""}`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
process.exit(failed.length ? 1 : 0);
