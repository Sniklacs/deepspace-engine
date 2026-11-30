// SUPPLEMENTAL DRIVE — ground controls build (Nov 2 2026).
// What the audit's 28 legs don't cover, plus the evidence run for the
// pointer-lock double-voice question:
//   A · profile prep — deal with the adjutant-appointment card the
//       player's way (it stood over the ground's stick anchor in the
//       first build drive and starved every (90,620) leg).
//   B · fast swipe (accel: 180° ≈ one screen width) + pitch to the
//       ±80° clamp + a slow-drag control (base rate untouched).
//   C · desktop pointer-lock EVENT STREAM — records exactly which
//       events fire (container pointermove clientX vs document
//       mousemove movementX) during a replica of audit leg 7.2.
//   D · settings through the real device record: lookSens ×2 doubles
//       the slow-drag rate; invertY flips the pitch's answer.
// Run: cd site && FLOW_PORT=4731 FLOW_CDP_PORT=9721 bun flow-check/ground-controls-supp-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { launchChrome, CDP, attachPage, evaluate, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4731);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-groundctl";

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(8)} ${id.padEnd(5)} ${name}${note ? " — " + note : ""}`);
}
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 240));
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });
const found = (note) => ({ status: "FINDING", note });

if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[gcs] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[gcs] dist server never came up"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => { const s = connect(443, "127.0.0.1"); s.once("connect", () => { s.destroy(); resolve(true); }); s.once("error", () => resolve(false)); });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[gcs] TLS front never came up"); process.exit(2); }
}
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") { const d = msg.params.exceptionDetails; exceptions.push((d.exception?.description || d.text || "exception").slice(0, 160)); }
});
const bodyText = () => evaluate(page, `document.body.innerText`);
const byTestId = (id) => evaluate(page, `(() => {
  const b = document.querySelector('[data-testid="${id}"]');
  if (!b || !b.offsetParent) return null;
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, left: r.left, top: r.top, right: r.right, bottom: r.bottom, text: b.textContent.trim().slice(0, 40) };
})()`);
const probe = (expr) => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__ground);
  if (!c) return null;
  const g = c.__ground;
  return (${expr});
})()`);
const pose = () => probe(`g.pose()`);
const tStart = (pts) => page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pts });
const tMove = (pts) => page.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pts });
const tEnd = (pts = []) => page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: pts });
const mouse = (type, x, y, buttons = 0) => page.send("Input.dispatchMouseEvent", { type, x, y, buttons, button: type === "mouseMoved" ? "none" : "left" });
const inGame = async () => !!(await evaluate(page, `[...document.querySelectorAll('button, [role="button"], a')].some(x => x.offsetParent && x.textContent.trim() === 'World')`).catch(() => false));
const dismissCard = async () => {
  for (let i = 0; i < 6; i++) {
    const t = await bodyText().catch(() => "");
    if (!/FIRST VISIT/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const b = [...document.querySelectorAll('button')].find(y => y.textContent.trim() === '✕');
      if (!b) return null;
      const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(900);
  }
};
// Cover-aware tapping, ported from the audit drive: a tap that lands
// on a card standing over the button is a probe defect, not a miss.
const hitTap = async (id) => evaluate(page, `(() => {
  const b = document.querySelector('[data-testid="${id}"]');
  if (!b) return "absent";
  b.scrollIntoView({ block: "center", inline: "center" });
  const r = b.getBoundingClientRect();
  const x = r.x + r.width / 2, y = r.y + r.height / 2;
  const top = document.elementFromPoint(x, y);
  if (top && (top === b || b.contains(top))) return "clear";
  return "covered:" + (top ? (top.getAttribute("data-testid") || top.tagName + "." + String(top.className).slice(0, 30)) : "?");
})()`);
const tapClear = async (id) => {
  const st = await hitTap(id).catch(() => "absent");
  if (st !== "clear") return st;
  const b = await byTestId(id);
  if (!b) return "absent";
  await tap(page, b.x, b.y);
  return "tapped";
};
const advanceCards = async () => {
  for (const re of [/^Got it$/, /^Next/, /Walk with me/, /^Appoint/, /^Later$/, /^Skip/]) {
    const b = await evaluate(page, `(() => {
      const re = ${re};
      const x = [...document.querySelectorAll('button, [role="button"], a')].find(y => y.offsetParent && re.test(y.textContent.trim()));
      if (!x) return null;
      const r = x.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (b) { await tap(page, b.x, b.y); await sleep(700); return true; }
  }
  return false;
};
const gotoGround = async () => {
  for (let i = 0; i < 14; i++) {
    if (await byTestId("ground-view")) return true;
    await dismissCard();
    if (await byTestId("beachhead-page")) {
      const st = await tapClear("beachhead-take-ground");
      if (st === "tapped") { await sleep(2200); if (await byTestId("ground-view")) return true; }
      else if (st.startsWith("covered")) await advanceCards();
    } else {
      const st = await tapClear("nav-beachhead");
      if (st.startsWith("covered") || st === "absent") await advanceCards();
      await sleep(1800);
    }
  }
  return !!(await byTestId("ground-view"));
};

// ---------- A · profile prep ----------
await emulate(page, { width: 390, height: 844, dpr: 2 });
await page.send("Page.navigate", { url: `${BASE}/play` });
await step("A.0", "session resumes in game", async () => {
  for (let i = 0; i < 40; i++) { if (await inGame()) return pass("in-game shell"); await sleep(2000); }
  return fail("no live session in the profile");
});
await step("A.1", "the adjutant-appointment card: what stands over the ground, dealt with the player's way", async () => {
  // The card is a shell-level overlay — inspect it wherever it stands.
  const card = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="adjutant-appointment"]');
    if (!el || !el.offsetParent) return null;
    const r = el.getBoundingClientRect();
    return { rect: { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom) },
             buttons: [...el.querySelectorAll('button')].map(b => b.textContent.trim().slice(0, 30)) };
  })()`);
  let tapped = null;
  if (card) {
    tapped = await evaluate(page, `(() => {
      const el = document.querySelector('[data-testid="adjutant-appointment"]');
      if (!el) return null;
      const btns = [...el.querySelectorAll('button')];
      const pick = btns.find(b => /later|defer|not now|✕/i.test(b.textContent)) || btns.find(b => /appoint|meet|accept/i.test(b.textContent)) || btns[0];
      if (!pick) return null;
      const r = pick.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: pick.textContent.trim().slice(0, 30) };
    })()`);
    if (tapped) { await tap(page, tapped.x, tapped.y); await sleep(2000); }
  }
  if (!(await gotoGround())) return fail(`ground never opened (card=${card ? JSON.stringify(card.buttons) : "none"}, tapped=${tapped?.text ?? "none"})`);
  const anchor = await evaluate(page, `(() => { const e = document.elementFromPoint(90, 620); return e ? e.tagName + ' < ' + (e.closest('[data-testid]')?.getAttribute('data-testid') || 'canvas?') : 'none'; })()`);
  if (!card) return pass(`no appointment card anywhere; (90,620) on the ground = ${anchor}`);
  return found(`card rect ${JSON.stringify(card.rect)} buttons [${card.buttons.join(" | ")}]; tapped "${tapped?.text ?? "none"}"; (90,620) on the ground now = ${anchor}`);
});

// ---------- B · phone supplemental legs ----------
await step("B.1", "fast swipe: 280px in ~100ms — does the accel curve turn the view toward 180°?", async () => {
  const p0 = await pose();
  const id = 71;
  // Start at x=300 like the audit's look legs: x=340 is inside the
  // side-tab rail (a button) — the first run's 0.00 was that probe
  // defect, the press belonged to the comms tab.
  await tStart([{ x: 300, y: 400, id }]);
  await sleep(40);
  for (let i = 1; i <= 6; i++) { await tMove([{ x: 300 - Math.round((280 * i) / 6), y: 400, id }]); await sleep(16); }
  await tEnd([{ x: 20, y: 400, id }]);
  await sleep(400);
  const p1 = await pose();
  const d = Math.abs(p1.yaw - p0.yaw);
  return d >= 1.9 ? pass(`Δyaw ${d.toFixed(2)} rad (${Math.round(d * 57.3)}°) for 280px — one-swipe turn territory (base rate alone would give 1.20)`) : fail(`Δyaw only ${d.toFixed(2)} rad — the curve did not engage`);
});
await step("B.2", "pitch: a long up-drag reaches the new clamp", async () => {
  const id = 72;
  await tStart([{ x: 300, y: 700, id }]);
  await sleep(40);
  for (let i = 1; i <= 12; i++) { await tMove([{ x: 300, y: 700 - Math.round((560 * i) / 12), id }]); await sleep(30); }
  await tEnd([{ x: 300, y: 140, id }]);
  await sleep(400);
  const p1 = await pose();
  return p1.pitch > 1.3 ? pass(`pitch ${p1.pitch.toFixed(2)} rad = ${Math.round(p1.pitch * 57.3)}° — at the ±80° clamp (was ±18°)`) : fail(`pitch stopped at ${p1.pitch.toFixed(2)} rad`);
});
await step("B.3", "slow-drag control: 100px at audit cadence still prices at the base rate", async () => {
  // restore pitch first (drag down), then the measured slow drag
  await drag(page, 300, 300, 300, 560, 12);
  await sleep(300);
  const p0 = await pose();
  await drag(page, 300, 400, 200, 400, 10);
  await sleep(400);
  const p1 = await pose();
  const d = Math.abs(p1.yaw - p0.yaw);
  return found(`100px slow → Δyaw ${d.toFixed(3)} rad (${(d / 100).toFixed(4)}/px vs base 0.0043 — accel must stay ~1.0 at this cadence)`);
});

// ---------- C · desktop pointer-lock event stream ----------
await step("C.1", "desktop: what actually fires during a 7.2-replica drag", async () => {
  await emulate(page, { width: 1280, height: 800, dpr: 1, mobile: false });
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await sleep(5000);
  if (!(await gotoGround())) return fail("desktop ground re-entry failed");
  await evaluate(page, `(() => {
    window.__ev = [];
    const cont = document.querySelector('[data-testid="ground-view"]');
    cont.addEventListener('pointermove', (e) => window.__ev.push({ k: 'pm', cx: e.clientX, mx: e.movementX, t: Math.round(e.timeStamp) }), true);
    document.addEventListener('mousemove', (e) => window.__ev.push({ k: 'mm', mx: e.movementX, t: Math.round(e.timeStamp) }), true);
    document.addEventListener('pointerlockchange', () => window.__ev.push({ k: 'lock', on: !!document.pointerLockElement }));
    return true;
  })()`);
  const p0 = await pose();
  await mouse("mousePressed", 640, 400, 1);
  await sleep(120);
  const lockAfterPress = await evaluate(page, `document.pointerLockElement ? document.pointerLockElement.getAttribute('data-testid') || 'other' : 'none'`);
  for (let i = 1; i <= 10; i++) { await mouse("mouseMoved", 640 - i * 20, 400, 1); await sleep(30); }
  await mouse("mouseReleased", 440, 400, 0);
  await sleep(500);
  const p1 = await pose();
  const ev = await evaluate(page, `window.__ev`);
  const pm = ev.filter((e) => e.k === "pm");
  const mm = ev.filter((e) => e.k === "mm");
  const sumMxDoc = mm.reduce((a, e) => a + Math.abs(e.mx || 0), 0);
  const pmCxDeltas = pm.reduce((a, e, i) => a + (i ? Math.abs(e.cx - pm[i - 1].cx) : 0), 0);
  const locks = ev.filter((e) => e.k === "lock").map((e) => (e.on ? "ON" : "off")).join(",");
  return found(`lock after press: ${lockAfterPress} · lock events: ${locks || "none"} · Δyaw ${Math.abs(p1.yaw - p0.yaw).toFixed(2)} rad · doc-mousemove Σ|movementX|=${sumMxDoc} (${mm.length} ev) · container-pointermove Σ|ΔclientX|=${pmCxDeltas} (${pm.length} ev)`);
});

await step("C.2", "lock artifact mechanism: the same 200px in 2px steps under lock", async () => {
  await evaluate(page, `(() => { window.__ev = []; return true; })()`);
  const p0 = await pose();
  await mouse("mousePressed", 640, 400, 1);
  await sleep(120);
  for (let i = 1; i <= 100; i++) { await mouse("mouseMoved", 640 - i * 2, 400, 1); await sleep(8); }
  await mouse("mouseReleased", 440, 400, 0);
  await sleep(500);
  const p1 = await pose();
  const ev = await evaluate(page, `window.__ev`);
  const mm = ev.filter((e) => e.k === "mm");
  const sumMxDoc = mm.reduce((a, e) => a + Math.abs(e.mx || 0), 0);
  return found(`100×2px under lock: Δyaw ${Math.abs(p1.yaw - p0.yaw).toFixed(2)} rad · Σ|movementX|=${sumMxDoc} over ${mm.length} events (honest deltas would sum to 200)`);
});

// ---------- D · settings through the device record ----------
await step("D.1", "lookSens ×2 in the device record doubles the slow-drag rate", async () => {
  await emulate(page, { width: 390, height: 844, dpr: 2 });
  await evaluate(page, `(() => {
    const k = 'dse.device.v1';
    const rec = JSON.parse(localStorage.getItem(k) || '{}');
    rec.lookSens = 2; rec.invertY = false;
    localStorage.setItem(k, JSON.stringify(rec));
    return true;
  })()`);
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await sleep(5000);
  if (!(await gotoGround())) return fail("ground re-entry failed after record change");
  const p0 = await pose();
  await drag(page, 300, 400, 200, 400, 10);
  await sleep(400);
  const p1 = await pose();
  const d = Math.abs(p1.yaw - p0.yaw);
  return d > 0.65 && d < 1.1 ? pass(`100px slow at ×2 → Δyaw ${d.toFixed(3)} (base ×2 = 0.86) — the record drives the look`) : fail(`Δyaw ${d.toFixed(3)} at lookSens ×2 — expected ≈0.86`);
});
await step("D.2", "invertY in the record flips the pitch's answer", async () => {
  await evaluate(page, `(() => {
    const k = 'dse.device.v1';
    const rec = JSON.parse(localStorage.getItem(k) || '{}');
    rec.lookSens = 1; rec.invertY = true;
    localStorage.setItem(k, JSON.stringify(rec));
    return true;
  })()`);
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await sleep(5000);
  if (!(await gotoGround())) return fail("ground re-entry failed");
  const p0 = await pose();
  await drag(page, 300, 500, 300, 400, 10); // drag UP: normal = pitch up (+)
  await sleep(400);
  const p1 = await pose();
  const dp = p1.pitch - p0.pitch;
  return dp < -0.1 ? pass(`up-drag at invertY → pitch Δ ${dp.toFixed(3)} (negative = inverted, as set)`) : fail(`pitch Δ ${dp.toFixed(3)} with invertY on — expected negative`);
});
await step("D.3", "restore the device record to defaults for the next crew", async () => {
  await evaluate(page, `(() => {
    const k = 'dse.device.v1';
    const rec = JSON.parse(localStorage.getItem(k) || '{}');
    rec.lookSens = 1; rec.fineAimSens = 0.6; rec.invertY = false; rec.fireSteer = true; rec.aimFriction = true;
    localStorage.setItem(k, JSON.stringify(rec));
    return true;
  })()`);
  return pass("lookSens 1 · fineAim 0.6 · invertY off · fireSteer on · aimFriction on");
});

console.log(`\n[gcs] exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 5)) console.log(`  EXC ${e}`);
console.log(`[gcs] done: ${results.length} records`);
process.exit(0);
