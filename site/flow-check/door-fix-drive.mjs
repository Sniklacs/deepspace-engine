// DOOR-FIX — proof drive (branch door-fix).
// The defect (Hans, Nov 19 ~04:09 EST, production): the home-ground
// door's "Step through the door" prompt stood while its taps were
// swallowed silently — stepThroughDoor re-judged atDoor at tap time
// and returned without a word. The fix: doorTapVerdict — the tap
// steps within DOOR_RANGE_M + 1.5 m, and past the margin it ANSWERS
// (line with the distance + door guide), never silence.
//
// Journey: login (seeded testwarlord1) → Cradle → home ground door →
//   L1  stand ~2.9 m (prompt standing) → real tap → STEP (exits).
//   L2  stand ~3.5 m (past the offer, inside the margin) → tap that
//       left the hand while the prompt stood (touchStart at 2.9 m,
//       walk out to ~3.5 m holding the touch, touchEnd) → STEP.
//       Fallback if the browser cancels that click: element.click()
//       at the same distance, reported as such.
//   L3  stand ~6 m → driven click on the (hidden) step button —
//       the exact handler a flicker-window tap lands in → NO step;
//       the answer line stands with "6 m" and the door guide lights.
//       Then walk home to the door and step for real (the road home
//       still works after an answer).
//   L4  720×1640: in-range step + the 6 m answer, once each.
// Pose truth: canvas.__ground.seat().pose (±0.01 m). Door at (0,125);
// segment distance = hypot(max(0,|x|−1.6), |z−125|).
// Run: FLOW_CDP_PORT=9771 bun ~/workspace/door-fix-drive/drive.mjs
import { mkdir, rm } from "node:fs/promises";

for (const k of ["http_proxy", "https_proxy", "HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "all_proxy"]) delete process.env[k];
process.env.NO_PROXY = ["127.0.0.1", "localhost", "127.0.0.141"].join(",");
const { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap: libTap, sleep } = await import("/home/hatch/workspace/door-fix-wt/site/flow-check/lib.mjs");

const BASE = "http://127.0.0.141:8942";
const OUT = "/home/hatch/workspace/door-fix-drive/shots";
const PROFILE = "/home/hatch/workspace/.door-fix-profile";
const PW = "test1234";
await mkdir(OUT, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });

const results = [];
let failures = 0;
function leg(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (!ok) failures += 1;
  console.log(`[door-fix-drive] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}

process.env.FLOW_BIND_IP = "127.0.0.141";
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: "127.0.0.141" });
const browser = await CDP.connect(wsUrl);
const P = await attachPage(browser, "about:blank");

const T = async (x, y) => { try { await libTap(P, x, y); } catch {} };
const bodyText = () => evaluate(P, `document.body.innerText`);
const findBtn = (re, exact = false) => evaluate(P, `(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re}; const exact = ${exact ? "true" : "false"};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (exact ? x.textContent.trim() === re : re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: b.textContent.trim().slice(0, 60), disabled: !!b.disabled };
})()`);
const setInput = (selector, value) => evaluate(P, `(() => {
  const inp = ${selector};
  if (!inp) return false;
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(value)});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(800);
  }
  console.log(`[door-fix-drive] waitFor TIMEOUT: ${label}`);
  return null;
}
async function shot(name) { try { await screenshot(P, `${OUT}/${name}.png`); console.log(`[door-fix-drive] shot ${name}.png`); } catch (e) { console.log("shot failed", name, e.message); } }

// ---------- overlays (the lab-batch crew's dismissal pattern) ----------
async function dismissOverlays(rounds = 8) {
  for (let i = 0; i < rounds; i++) {
    const t = await bodyText().catch(() => "");
    if (/ADJUTANT/i.test(t)) {
      const later = await findBtn("Later", true).catch(() => null) || await findBtn("I'm good", true).catch(() => null);
      if (later) { await T(later.x, later.y); await sleep(1200); continue; }
    }
    if (/FIRST VISIT/i.test(t)) {
      const x = await evaluate(P, `(() => {
        const b = [...document.querySelectorAll('button')].find(el =>
          el.offsetParent && (/^(✕|×)$/.test(el.textContent.trim()) || /close/i.test(el.getAttribute('aria-label') || '')));
        if (!b) return null;
        const r = b.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      })()`).catch(() => null);
      if (x) { await T(x.x, x.y); await sleep(1200); continue; }
      const next = await findBtn(/Next/i).catch(() => null);
      if (next) { await T(next.x, next.y); await sleep(1200); continue; }
      return;
    }
    const b = await findBtn(/^(Skip|Got it|I'm good|Close|Dismiss)$/).catch(() => null)
      || await findBtn(/Skip|I'm good/i).catch(() => null);
    if (!b) return;
    await T(b.x, b.y);
    await sleep(1200);
  }
}

// ---------- login (the lab-batch crew's proven sequence) ----------
async function loginAs(uname) {
  await P.send("Page.navigate", { url: `${BASE}/play` }).catch(() => null);
  const ready = await waitFor(async () => {
    const t = await bodyText().catch(() => "");
    return t.length > 120 && /Create an account|Found a Colony|Choose Your Legend|Cradle|Colony|World/i.test(t) ? true : null;
  }, 240000, "app ready");
  if (!ready) return false;
  if (await findBtn("World", true).catch(() => null)) return true;
  let t = await bodyText();
  if (/Tap to enter/i.test(t)) {
    const door = await findBtn(/Tap to enter/i);
    if (door) { await T(door.x, door.y); await sleep(2500); t = await bodyText(); }
    if (await findBtn("World", true).catch(() => null)) return true;
  }
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await T(en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await T(cont.x, cont.y); await sleep(2000); t = await bodyText(); }
  }
  // Flip to Log In — and PROVE the flip (the card heading changes to
  // "Return to the Cradle"). A tap that lands before hydration is a
  // tap into the void; retry until the card itself answers.
  for (let i = 0; i < 8; i++) {
    t = await bodyText();
    if (/Return to the Cradle/i.test(t)) break;
    const tab = await findBtn("Log In", true).catch(() => null);
    if (tab) await T(tab.x, tab.y);
    await sleep(1500);
  }
  // Set the credentials — and prove they stuck (hydration can
  // overwrite values set too early).
  for (let i = 0; i < 6; i++) {
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, uname);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PW);
    await sleep(500);
    const stuck = await evaluate(P, `(() => { const n = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const p = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!n && n.value === ${JSON.stringify(uname)} && !!p && p.value.length >= 4; })()`).catch(() => false);
    if (stuck) break;
  }
  const submit = await evaluate(P, `(() => {
    const bs = [...document.querySelectorAll('button')].filter(b => b.offsetParent && /enter|log ?in/i.test(b.textContent) && b.getBoundingClientRect().width > 150);
    const b = bs[bs.length - 1];
    if (!b) return null;
    b.scrollIntoView({ block: 'center', inline: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 40) };
  })()`).catch(() => null);
  if (!submit) return false;
  await T(submit.x, submit.y);
  // The prologue plays on login — skip it by its own door when it
  // stands, then wait for the shell's World tab.
  const inShell = await waitFor(async () => {
    const tt = await bodyText().catch(() => "");
    if (/Incorrect password|No colony with that name/.test(tt)) return "bad-creds";
    const skip = await findBtn(/Skip to the Cradle/i).catch(() => null) || await findBtn(/SKIP INTRO/i).catch(() => null);
    if (skip) { await T(skip.x, skip.y); await sleep(1500); }
    return (await findBtn("World", true).catch(() => null)) ? true : null;
  }, 120000, "shell after login");
  return inShell === true;
}

// ---------- ground ----------
const probe = () => evaluate(P, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__ground);
  if (!c || !c.__ground) return null;
  const g = c.__ground;
  const s = g.seat ? g.seat() : null;
  const f = g.fight ? g.fight() : null;
  return { pose: s ? s.pose : null, phase: f ? f.phase : null };
})()`).catch(() => null);
const segDist = (p) => Math.hypot(Math.max(0, Math.abs(p.x) - 1.6), Math.abs(p.z - 125));
const promptState = () => evaluate(P, `(() => {
  const wrap = document.querySelector('[data-testid="ground-door-step"]')?.closest('div');
  const btn = document.querySelector('[data-testid="ground-door-step"]');
  if (!btn || !wrap) return null;
  const r = btn.getBoundingClientRect();
  const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  const top = document.elementFromPoint(cx, cy);
  return { display: getComputedStyle(wrap).display, x: cx, y: cy,
    rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
    top: top ? (top.tagName + ':' + (top.getAttribute('data-testid') || top.textContent.trim().slice(0, 24))) : null,
    topIsBtn: top === btn };
})()`).catch(() => null);
// Poll the exit after a step tap (the exit's save flush can take
// seconds on a cold dev route — run 3's L2 re-entry proved the L1
// exit completed after the fixed 2.5 s check had already failed it).
async function waitExit(timeoutMs = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    if (!(await onGround())) return Date.now() - t0;
    await sleep(1000);
  }
  return null;
}
const noteState = () => evaluate(P, `(() => {
  const n = document.querySelector('[data-testid="ground-door-note"]');
  const gate = document.querySelector('[data-testid="ground-door-gate"]');
  const arrow = document.querySelector('[data-testid="ground-door-arrow"]');
  return {
    note: n ? n.textContent : null,
    gate: gate ? getComputedStyle(gate).display + "/" + getComputedStyle(gate).opacity : null,
    arrowOpacity: arrow ? getComputedStyle(arrow).opacity : null,
  };
})()`).catch(() => null);
const onGround = async () => { const s = await probe().catch(() => null); return !!s?.pose; };

async function enterGround() {
  await dismissOverlays();
  const findDoor = async () => {
    const d = await evaluate(P, `(() => { const e = document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
    if (d) return d;
    return await findBtn(/Step onto the home ground/i).catch(() => null);
  };
  const door = await waitFor(findDoor, 60000, "cradle home-ground door");
  if (!door) return false;
  await T(door.x, door.y);
  // The ground route's first compile can outlast one pose wait on a
  // cold server (probe + run 4 both lost an entry here): if the pose
  // doesn't come, tap the door once more and wait longer.
  let inG = await waitFor(async () => (await probe())?.pose ? true : null, 90000, "ground pose");
  if (!inG) {
    const again = await findDoor().catch(() => null);
    if (again) await T(again.x, again.y);
    inG = await waitFor(async () => (await probe())?.pose ? true : null, 150000, "ground pose (retry)");
  }
  return !!inG;
}

// keyboard walking, closed-loop on the probe pose
const key = (type, code, keyName, vk) => P.send("Input.dispatchKeyEvent", { type, code, key: keyName, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }).catch(() => {});
const keyDown = (code, keyName, vk) => key("keyDown", code, keyName, vk);
const keyUp = (code, keyName, vk) => key("keyUp", code, keyName, vk);
let speedEst = 4; // m/s, recalibrated on the first leg
async function pulse(code, keyName, vk, ms) {
  await keyDown(code, keyName, vk);
  await sleep(ms);
  await keyUp(code, keyName, vk);
  await sleep(140);
}
async function walkToDist(target, tol = 0.12, timeoutMs = 90000) {
  const t0 = Date.now();
  let last = null;
  while (Date.now() - t0 < timeoutMs) {
    const s = await probe();
    if (!s?.pose) { await sleep(300); continue; }
    const d = segDist(s.pose);
    last = d;
    if (Math.abs(d - target) <= tol) return d;
    const away = d < target; // door behind (yaw π faces the shore, −z): W walks away, S walks back
    const gap = Math.abs(target - d);
    const ms = Math.max(30, Math.min(700, (gap / speedEst) * 1000 * 0.75));
    const before = d;
    if (away) await pulse("KeyW", "w", 87, ms); else await pulse("KeyS", "s", 83, ms);
    const s2 = await probe();
    if (s2?.pose) {
      const moved = Math.abs(segDist(s2.pose) - before);
      if (moved > 0.05 && ms > 0) speedEst = Math.max(1.5, Math.min(9, (moved / (ms / 1000)) * 0.6 + speedEst * 0.4));
    }
  }
  return last;
}

// ================= 390×844 =================
await emulate(P, { width: 390, height: 844, dpr: 2, mobile: true });
leg("login testwarlord1 (390×844)", await loginAs("testwarlord1"));
leg("enter home ground", await enterGround());
await dismissOverlays();
{
  const s = await probe();
  leg("spawn stands at the door (segment dist ≤ 3)", !!s?.pose && segDist(s.pose) <= 3, s?.pose ? `pose=${JSON.stringify(s.pose)} dist=${segDist(s.pose).toFixed(2)} phase=${s.phase}` : "no pose");
}

// ---- L1: ~2.9 m, prompt standing, real tap → step ----
{
  const d = await walkToDist(2.9, 0.12);
  const ps = await promptState();
  leg("L1 at ~2.9 m the prompt stands", !!ps && ps.display !== "none", `dist=${d?.toFixed(2)} display=${ps?.display}`);
  await shot("l1-at-2_9m-prompt-standing");
  await dismissOverlays(2);
  const ps2 = await promptState();
  console.log(`[door-fix-drive] L1 tap target: rect=${JSON.stringify(ps2?.rect)} top=${ps2?.top} topIsBtn=${ps2?.topIsBtn}`);
  if (ps2) await T(ps2.x, ps2.y);
  const exitMs = await waitExit(30000);
  leg("L1 tap at ~2.9 m STEPS (ground left behind)", exitMs !== null, `dist=${d?.toFixed(2)} exitMs=${exitMs ?? "none in 30s"} topIsBtn=${ps2?.topIsBtn}`);
  await shot("l1-after-step-cradle");
}

// ---- L2: the flicker tap — touch leaves the hand at 2.9 m, lands at ~3.5 m → step ----
{
  leg("L2 re-enter ground", await enterGround());
  await dismissOverlays();
  const d0 = await walkToDist(2.9, 0.1);
  const ps = await promptState();
  let method = "touch-hold";
  if (ps && ps.display !== "none") {
    await P.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: ps.x, y: ps.y, id: 7 }] }).catch(() => {});
    const d1 = await walkToDist(3.5, 0.12);
    await P.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }).catch(() => {});
    let still = (await waitExit(15000)) === null;
    if (still) {
      // The browser cancelled the held click (target hid mid-gesture):
      // fall back to the handler a flicker tap lands in, at the same range.
      method = "element.click fallback (browser cancelled the held-touch click)";
      await evaluate(P, `document.querySelector('[data-testid="ground-door-step"]')?.click()`).catch(() => {});
      still = (await waitExit(15000)) === null;
    }
    leg("L2 tap begun at 2.9 m, judged at ~3.5 m STEPS (margin honors the standing prompt)", !still, `from=${d0?.toFixed(2)} judged=${d1?.toFixed(2)} via ${method}`);
  } else {
    leg("L2 tap begun at 2.9 m, judged at ~3.5 m STEPS", false, `prompt not standing at 2.9 m (display=${ps?.display})`);
  }
  await shot("l2-after-margin-step");
}

// ---- L3: ~6 m — the tap ANSWERS (line + guide), no step; then walk home and step ----
{
  leg("L3 re-enter ground", await enterGround());
  await dismissOverlays();
  const d = await walkToDist(6.0, 0.2);
  const ps = await promptState();
  leg("L3 at ~6 m the prompt is NOT standing (offer stays strict)", !!ps && ps.display === "none", `dist=${d?.toFixed(2)} display=${ps?.display}`);
  await evaluate(P, `document.querySelector('[data-testid="ground-door-step"]')?.click()`).catch(() => {});
  await sleep(900);
  const ns = await noteState();
  const still = await onGround();
  leg("L3 tap at ~6 m does NOT step", !!still, `dist=${d?.toFixed(2)}`);
  leg("L3 the tap ANSWERS: line names the door and the distance", !!ns?.note && /door/i.test(ns.note) && /6\s*m/.test(ns.note), `note=${JSON.stringify(ns?.note)}`);
  leg("L3 the door guide lights (gate/arrow up)", !!ns && ((ns.arrowOpacity && ns.arrowOpacity !== "0") || (ns.gate && !/none/.test(ns.gate))), `gate=${ns?.gate} arrowOpacity=${ns?.arrowOpacity}`);
  await shot("l3-at-6m-answer-line-and-guide");
  const dBack = await walkToDist(2.8, 0.15);
  const ps2 = await promptState();
  if (ps2 && ps2.display !== "none") { await T(ps2.x, ps2.y); await sleep(2500); }
  leg("L3 walk home after the answer and step for real", !(await onGround()), `back to dist=${dBack?.toFixed(2)}`);
}

// ================= 720×1640 =================
await emulate(P, { width: 720, height: 1640, dpr: 2, mobile: true });
await sleep(1200);
{
  leg("L4 enter ground at 720×1640", await enterGround());
  await dismissOverlays();
  const d = await walkToDist(2.9, 0.12);
  const ps = await promptState();
  console.log(`[door-fix-drive] L4 tap target: rect=${JSON.stringify(ps?.rect)} top=${ps?.top} topIsBtn=${ps?.topIsBtn}`);
  let exitMs = null;
  if (ps && ps.display !== "none") { await shot("l4-at-2_9m-720"); await T(ps.x, ps.y); exitMs = await waitExit(30000); }
  leg("L4 tap at ~2.9 m STEPS at 720×1640", exitMs !== null, `dist=${d?.toFixed(2)} exitMs=${exitMs ?? "none in 30s"} topIsBtn=${ps?.topIsBtn}`);
  leg("L4 re-enter ground", await enterGround());
  await dismissOverlays();
  const d6 = await walkToDist(6.0, 0.2);
  await evaluate(P, `document.querySelector('[data-testid="ground-door-step"]')?.click()`).catch(() => {});
  await sleep(900);
  const ns = await noteState();
  leg("L4 tap at ~6 m ANSWERS at 720×1640 (no step, line + guide)", (await onGround()) && !!ns?.note && /6\s*m/.test(ns.note), `dist=${d6?.toFixed(2)} note=${JSON.stringify(ns?.note)}`);
  await shot("l4-at-6m-answer-720");
}

console.log(`\n[door-fix-drive] ${results.filter(r => r.ok).length}/${results.length} legs PASS`);
try { await browser.close(); } catch {}
try { proc.kill(); } catch {}
process.exit(failures ? 1 : 0);
