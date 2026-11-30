// TARGETED CHECK — FIRST-PERSON GROUND PROTOTYPE (owner Oct 24 2026:
// "get me into a first person skin, I want to start moving — let's get a
// joystick made", amended same hour: BOTH first and third person, on
// Draconian-textured ground).
//
// Driven at phone size (390×844, real touch events) on a fresh profile
// against a locally served build of THIS tree, then a desktop leg
// (1280×800, WASD + mouse-drag look):
//
//   · the Beachhead wide view carries the "Take the ground" door (≥44px);
//     tapping it opens the ground overlay on the player's own layout.
//   · spawn reads: the ground probe (canvas.__ground, the house canvas
//     pattern) reports the pose — rear staging, facing the shore (S).
//   · the canvas actually PAINTS a scene (pixel census: many distinct
//     colors — sky, ridge, floor, walls — not a blank buffer).
//   · JOYSTICK: a held left-thumb push walks the body toward the shore
//     (pose delta proves it), and the frame rate stays honest (probe fps).
//   · LOOK: a right-side drag turns the view (yaw delta proves it).
//   · CAMERA SWITCH: the in-scene toggle flips first → third (probe) →
//     first; the third-person shot is screenshotted for the figure.
//   · COLLISION (when a bunker stands in the spawn's shoreward path):
//     a long walk stops at the bunker's face, never inside it. The math
//     itself is pinned by game/ground/ground-model.test.ts.
//   · EXIT LAW: Back removes the overlay; the wide view is underneath,
//     exactly as left.
//   · DESKTOP: WASD walks (KeyW hold), mouse-drag turns, exit by click.
//
// Run: cd site && bun flow-check/fps-ground-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, click, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4613);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-fpsground";
const W = 390, H = 844;

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(12)} ${id.padEnd(5)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 240));
    try { await screenshot(page, `${SHOTS}/fpsground-fail-${id.replace(/\./g, "_")}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });
const notVerified = (note) => ({ status: "NOT VERIFIED", note });

const bodyText = () => evaluate(page, `document.body.innerText`);
const findBtn = (re, exact = false) => evaluate(page, `(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re}; const exact = ${exact ? "true" : "false"};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (exact ? x.textContent.trim() === re : re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: b.textContent.trim().slice(0, 60), disabled: !!b.disabled };
})()`);
const setInput = (selector, value) => evaluate(page, `(() => {
  const inp = ${selector};
  if (!inp) return false;
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(value)});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height,
    text: (el.textContent || '').trim().slice(0, 200), disabled: !!el.disabled };
})()`);
const tapTestId = async (id) => {
  const el = await byTestId(id);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
const tapNav = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
async function waitReady(ms = 150000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await bodyText().catch(() => "");
    if (t.length > 120 && /Create an account|Found a Colony|Choose Your Legend|FOUNDING|Cradle|Colony|World/i.test(t)) return true;
    await sleep(1500);
  }
  return false;
}
const inGame = async () => !!(await findBtn("World", true).catch(() => null));
const dismissCard = async () => {
  for (let i = 0; i < 6; i++) {
    const t = await bodyText().catch(() => "");
    if (!/FIRST VISIT/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const btns = [...document.querySelectorAll('button')].filter(b => b.offsetParent && b.textContent.trim() === '✕');
      for (const b of btns) {
        let el = b;
        for (let d = 0; d < 6 && el; d++) {
          el = el.parentElement;
          if (el && /FIRST VISIT/i.test(el.textContent || '') && (el.textContent || '').length < 2500) {
            const r = b.getBoundingClientRect();
            return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
          }
        }
      }
      return null;
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(900);
  }
};
// The ground probe: the ground canvas carries __ground (pose/fps/camMode/scene).
const probe = (expr) => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__ground);
  if (!c) return null;
  const g = c.__ground;
  return (${expr});
})()`);
const pose = () => probe(`g.pose()`);
const holdTouch = async (x1, y1, x2, y2, holdMs) => {
  await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x1, y: y1, id: 1 }] });
  const steps = 6;
  for (let i = 1; i <= steps; i++) {
    await page.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x1 + ((x2 - x1) * i) / steps, y: y1 + ((y2 - y1) * i) / steps, id: 1 }] });
    await sleep(40);
  }
  await sleep(holdMs);
  await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
};

// ---------- boot (house pattern) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[fps] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[fps] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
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
  if (!frontUp) { console.error("[fps] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[fps] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: W, height: H, dpr: 2 });
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200));
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    exceptions.push(`NATIVE DIALOG (${msg.params.type}): ${(msg.params.message || "").slice(0, 120)}`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

// ---------- Journey 0 — the standard test player's road in ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
const ACCOUNT = "GroundCrew" + String(Date.now()).slice(-6);
await step("0.1", "land, sign up, found, in game", async () => {
  if (!firstReady) return fail("page never rendered a known surface within 180s");
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
    let stuck = false;
    for (let attempt = 0; attempt < 6 && !stuck; attempt++) {
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Fl0w!CrewPass");
      await sleep(1200);
      stuck = await evaluate(page, `(() => { const name = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const pw = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!name && name.value === ${JSON.stringify(ACCOUNT)} && !!pw && pw.value.length >= 4; })()`).catch(() => false);
    }
    if (!stuck) return fail("sign-up inputs never stuck (hydration kept resetting them)");
    const b = await findBtn(/Create Account/i);
    if (!b) return fail("no Create Account button after filling the form");
    await tap(page, b.x, b.y);
    await sleep(5000);
  }
  t = await bodyText();
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await tap(page, en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(3000); }
  }
  const planetPts = () => evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c || !c.__planets) return null; const r = c.getBoundingClientRect(); const dpr = c.width / r.width; return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr })); })()`);
  for (let attempt = 0; attempt < 2; attempt++) {
    let pts = await planetPts();
    if (pts && pts.length) {
      const geo = await evaluate(page, `(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
      await drag(page, geo.x + geo.w * 0.5, geo.y + geo.h * 0.5, geo.x + geo.w * 0.28, geo.y + geo.h * 0.53);
      await sleep(1500);
      pts = await planetPts();
      const pick = pts.find((p) => /dracon/i.test(p.id)) || pts[0];
      await tap(page, pick.x, pick.y);
      await sleep(2800);
      const claim = await findBtn(/Claim|Found|Colonize|Settle|Enter/i);
      if (claim) { await tap(page, claim.x, claim.y); await sleep(3000); }
    }
    t = await bodyText();
    if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
      for (let i = 0; i < 5; i++) { const got = await findBtn("Got it", true).catch(() => null); if (!got) break; await tap(page, got.x, got.y); await sleep(900); }
      const race = await findBtn(/draconian/i);
      if (race) { await tap(page, race.x, race.y); await sleep(1000); }
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "GroundCrew Cradle");
      await sleep(500);
      const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (b) { await tap(page, b.x, b.y); await sleep(6000); }
    }
    if (await inGame()) break;
    await sleep(4000);
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  return pass(`account ${ACCOUNT} founded and in game; health serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// ---------- Journey 1 — the ground, by thumb ----------
const gotoBeachhead = async () => {
  for (let i = 0; i < 10; i++) {
    await dismissCard();
    await tapNav("nav-beachhead");
    await sleep(2000);
    if (await byTestId("beachhead-page")) { await dismissCard(); return true; }
  }
  return false;
};
await step("1.1", "open the Beachhead page; the Take-the-ground door stands on it", async () => {
  if (!(await gotoBeachhead())) return fail("beachhead page never rendered");
  const door = await byTestId("beachhead-take-ground");
  if (!door) return fail("no Take-the-ground door on the wide view");
  if (door.h < 44) return fail(`door under the 44px floor: ${door.h}px`);
  return pass(`door "${door.text}" at ${Math.round(door.w)}×${Math.round(door.h)}px`);
});
await step("1.2", "the door opens the ground on the player's own layout", async () => {
  if (!(await tapTestId("beachhead-take-ground"))) return fail("door tap did not land");
  await sleep(2200);
  if (!(await byTestId("ground-view"))) return fail("ground view never opened");
  const info = await byTestId("ground-scene-info");
  const p = await pose();
  if (!p) return fail("ground probe (__ground) not exposed on the canvas");
  if (Math.abs(p.yaw - Math.PI) > 0.02) return fail(`spawn should face the shore (yaw π), got ${p.yaw.toFixed(3)}`);
  await screenshot(page, `${SHOTS}/fps-ground-first.png`);
  return pass(`scene: ${info?.text}; spawn (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) facing S`);
});
await step("1.3", "the canvas paints a real place (pixel census) + honest frame rate", async () => {
  const colors = await evaluate(page, `(() => {
    const c = [...document.querySelectorAll('canvas')].find(x => x.__ground);
    if (!c) return -1;
    const t = document.createElement('canvas'); t.width = 96; t.height = 160;
    const g = t.getContext('2d'); g.drawImage(c, 0, 0, 96, 160);
    const d = g.getImageData(0, 0, 96, 160).data;
    const s = new Set();
    for (let i = 0; i < d.length; i += 16) s.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
    return s.size;
  })()`);
  if (colors < 40) return fail(`canvas reads near-blank: ${colors} distinct colors in the sample`);
  await sleep(1200);
  const fps = await probe(`g.fps()`);
  if (!fps || fps < 15) return fail(`frame rate under the floor: ${fps} fps at 390×844`);
  return pass(`${colors} distinct colors sampled; ${fps} fps at 390×844 (emulated CPU render)`);
});
await step("1.4", "joystick: a held left-thumb push walks the body toward the shore", async () => {
  const p0 = await pose();
  await holdTouch(90, 640, 90, 578, 1700);
  await sleep(500);
  const p1 = await pose();
  const dist = Math.hypot(p1.x - p0.x, p1.z - p0.z);
  if (dist < 1.2) return fail(`body barely moved: ${dist.toFixed(2)}m`);
  if (p1.z > p0.z - 0.8) return fail(`movement not toward the shore: Δz=${(p1.z - p0.z).toFixed(2)}`);
  await screenshot(page, `${SHOTS}/fps-ground-walk.png`);
  return pass(`walked ${dist.toFixed(1)}m (Δz ${(p1.z - p0.z).toFixed(1)}) under the thumb`);
});
await step("1.5", "look: a right-side drag turns the view", async () => {
  const p0 = await pose();
  await drag(page, 305, 420, 195, 420, 14);
  await sleep(500);
  const p1 = await pose();
  const dyaw = Math.abs(p1.yaw - p0.yaw);
  if (dyaw < 0.2) return fail(`yaw barely moved: Δ${dyaw.toFixed(3)}`);
  return pass(`Δyaw ${dyaw.toFixed(2)} rad from one drag`);
});
await step("1.6", "camera switch: first → third (hero standing on the ground) → first", async () => {
  if ((await probe(`g.camMode()`)) !== "first") return fail("probe does not start in first person");
  if (!(await tapTestId("ground-cam-toggle"))) return fail("no camera toggle in scene");
  await sleep(900);
  if ((await probe(`g.camMode()`)) !== "third") return fail("toggle did not reach third person");
  await screenshot(page, `${SHOTS}/fps-ground-third.png`);
  if (!(await tapTestId("ground-cam-toggle"))) return fail("camera toggle gone in third person");
  await sleep(900);
  if ((await probe(`g.camMode()`)) !== "first") return fail("toggle did not return to first person");
  return pass("both cameras live; the switch never leaves the scene");
});
await step("1.7", "collision: a walk into concrete stops at its face, never inside it", async () => {
  const R = 0.45;
  const boxes = await probe(`g.scene.boxes.map(b => ({ kind: b.kind, cx: b.cx, cz: b.cz, hw: b.hw, hd: b.hd }))`);
  if (!boxes || !boxes.length) return notVerified("the scene holds no solid boxes");
  // AIM first: the nearest bunker's center, turned to with measured
  // look-drags (the 1.5 calibration: Δyaw ≈ drag dx × 0.0043).
  const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  let p = await pose();
  const bunkers = boxes.filter((b) => b.kind === "bunker")
    .sort((a, b) => Math.hypot(a.cx - p.x, a.cz - p.z) - Math.hypot(b.cx - p.x, b.cz - p.z));
  const target = bunkers[0];
  if (!target) return notVerified("no bunker on this ground");
  for (let i = 0; i < 3; i++) {
    p = await pose();
    const dyaw = wrap(Math.atan2(target.cx - p.x, target.cz - p.z) - p.yaw);
    if (Math.abs(dyaw) < 0.05) break;
    const dxPx = Math.max(-300, Math.min(300, Math.round(dyaw / 0.0043)));
    await drag(page, 300, 420, 300 + dxPx, 420, 16);
    await sleep(350);
  }
  p = await pose();
  const aimErr = Math.abs(wrap(Math.atan2(target.cx - p.x, target.cz - p.z) - p.yaw));
  if (aimErr > 0.12) return notVerified(`could not aim at the bunker (bearing error ${aimErr.toFixed(2)} rad after drags)`);
  const dist0 = Math.hypot(target.cx - p.x, target.cz - p.z);
  // WALK: held pushes until some solid box's face stops the body.
  // The verdict reads the gap against EVERY box: whichever concrete
  // the body actually met is the one that must have stopped it.
  const gapTo = (q, b) => Math.max(Math.abs(q.x - b.cx) - (b.hw + R), Math.abs(q.z - b.cz) - (b.hd + R));
  let best = { gap: Infinity, kind: "none" };
  for (let i = 0; i < 16; i++) {
    await holdTouch(90, 640, 90, 572, 1300);
    await sleep(250);
    const q = await pose();
    for (const b of boxes) {
      const g = gapTo(q, b);
      if (g < best.gap) best = { gap: g, kind: b.kind };
    }
    if (best.gap <= 0.03) break;
  }
  if (best.gap < -0.05) return fail(`the body penetrated a ${best.kind} (gap ${best.gap.toFixed(2)}m)`);
  if (best.gap > 0.6) return fail(`the walk toward the bunker ${dist0.toFixed(0)}m away never met concrete (closest gap ${best.gap.toFixed(2)}m)`);
  return pass(`aimed at the bunker ${dist0.toFixed(0)}m off, walked, and a ${best.kind} stopped the body at its face (gap ${Math.max(0, best.gap).toFixed(2)}m, never inside)`);
});
await step("1.8", "exit law: Back returns to the wide view as it was left", async () => {
  const exitBtn = await byTestId("ground-exit");
  if (!exitBtn || exitBtn.h < 44) return fail(`exit missing or under the floor: ${exitBtn ? exitBtn.h + "px" : "absent"}`);
  if (!(await tapTestId("ground-exit"))) return fail("exit tap did not land");
  await sleep(1200);
  if (await byTestId("ground-view")) return fail("ground view still open after exit");
  if (!(await byTestId("beachhead-view"))) return fail("wide view not restored underneath");
  return pass("overlay gone; the wide view stands as left");
});

// ---------- Journey 2 — desktop: keys + mouse ----------
await step("2.1", "desktop leg: WASD walks, mouse-drag turns, exit by click", async () => {
  await emulate(page, { width: 1280, height: 800, dpr: 1, mobile: false });
  await sleep(800);
  const door = await byTestId("beachhead-take-ground");
  if (!door) return fail("door missing at desktop size");
  await click(page, door.x, door.y);
  await sleep(2000);
  if (!(await byTestId("ground-view"))) return fail("ground view never opened on desktop");
  const p0 = await pose();
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", code: "KeyW", key: "w" });
  await sleep(1400);
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", code: "KeyW", key: "w" });
  await sleep(400);
  const p1 = await pose();
  const dist = Math.hypot(p1.x - p0.x, p1.z - p0.z);
  if (dist < 1) return fail(`KeyW moved the body only ${dist.toFixed(2)}m`);
  // mouse-drag look on the right half
  await page.send("Input.dispatchMouseEvent", { type: "mousePressed", x: 900, y: 400, button: "left", clickCount: 1 });
  for (let i = 1; i <= 10; i++) {
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 900 - i * 14, y: 400, button: "left" });
    await sleep(30);
  }
  await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: 760, y: 400, button: "left", clickCount: 1 });
  await sleep(400);
  const p2 = await pose();
  if (Math.abs(p2.yaw - p1.yaw) < 0.2) return fail(`mouse drag barely turned: Δyaw ${Math.abs(p2.yaw - p1.yaw).toFixed(3)}`);
  await screenshot(page, `${SHOTS}/fps-ground-desktop.png`);
  const exitBtn = await byTestId("ground-exit");
  await click(page, exitBtn.x, exitBtn.y);
  await sleep(1000);
  if (await byTestId("ground-view")) return fail("ground view still open after desktop exit");
  return pass(`KeyW walked ${dist.toFixed(1)}m; mouse drag Δyaw ${Math.abs(p2.yaw - p1.yaw).toFixed(2)}; exited clean`);
});

// ---------- verdict ----------
const fails = results.filter((r) => r.status === "FAIL");
const nvs = results.filter((r) => r.status === "NOT VERIFIED");
console.log(`\n[fps] ${results.length - fails.length - nvs.length} PASS · ${fails.length} FAIL · ${nvs.length} NOT VERIFIED · ${exceptions.length} JS exceptions`);
if (exceptions.length) console.log("[fps] exceptions:", exceptions.slice(0, 4).join(" | "));
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails.length ? 1 : 0);
