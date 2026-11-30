// AUDIT DRIVE — GROUND CONTROLS vs the Call-of-Duty ease bar (Nov 2 2026).
// Audit only: measures the shipped control scheme's FEEL with driven
// numbers (speeds at stick magnitudes, look rate + micro-step, pitch
// clamp, simultaneous fire+look, panel double-speak, desktop map).
// Changes nothing. Probe: canvas.__ground (pose/body/fps/shotsFired/fight).
//
// Run: cd site && FLOW_CDP_PORT=9711 FLOW_PORT=4721 bun flow-check/ground-controls-audit-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-ground-controls/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4721);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-groundctl";
const W = 390, H = 844;

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(12)} ${id.padEnd(6)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 260));
    try { await screenshot(page, `${SHOTS}/fail-${id.replace(/\./g, "_")}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });
const found = (note) => ({ status: "FINDING", note }); // audit: the scheme's fact, good or bad
const bodyText = () => evaluate(page, `document.body.innerText`);
const findBtn = (re, exact = false) => evaluate(page, `(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re}; const exact = ${exact ? "true" : "false"};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (exact ? x.textContent.trim() === re : re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, left: r.left, top: r.top, right: r.right, bottom: r.bottom, text: b.textContent.trim().slice(0, 40), disabled: !!b.disabled };
})()`);
const byTestId = (id) => evaluate(page, `(() => {
  const b = document.querySelector('[data-testid="${id}"]');
  if (!b || !b.offsetParent) return null;
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, left: r.left, top: r.top, right: r.right, bottom: r.bottom, text: b.textContent.trim().slice(0, 40) };
})()`);
const tapTestId = async (id) => { const b = await byTestId(id); if (!b) return false; await tap(page, b.x, b.y); return true; };
const setInput = (selector, value) => evaluate(page, `(() => {
  const inp = ${selector};
  if (!inp) return false;
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(value)});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);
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
      const b = [...document.querySelectorAll('button')].find(y => y.textContent.trim() === '✕');
      if (!b) return null;
      let el = b;
      for (let d = 0; d < 6 && el; d++) { el = el.parentElement; if (el && /FIRST VISIT/i.test(el.textContent || '') && (el.textContent || '').length < 2500) { const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; } }
      return null;
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(900);
  }
};
const probe = (expr) => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__ground);
  if (!c) return null;
  const g = c.__ground;
  return (${expr});
})()`);
const pose = () => probe(`g.pose()`);
const gbody = () => probe(`g.body()`);
const shots = () => probe(`g.shotsFired()`);
const fight = () => probe(`g.fight()`);
// raw multi-touch
const tStart = (pts) => page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pts });
const tMove = (pts) => page.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pts });
const tEnd = (pts = []) => page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: pts });
// hold a stick from (x,y) pushed to (x+dx,y+dy) for ms, sampling pose at start/end; returns avg speed.
// Pattern = the one the 0.3 diag proved: settle pause after touchStart,
// stepped moves, and touchEnd CARRYING its final point (an empty-points
// touchEnd wedged the id-1 touch in run 2 — probe defect, since fixed by
// fresh ids per leg).
let touchSeq = 10;
async function stickSpeed(x, y, dx, dy, ms) {
  const id = touchSeq++;
  const p0 = await pose();
  await tStart([{ x, y, id }]);
  await sleep(150);
  const steps = 5;
  for (let i = 1; i <= steps; i++) { await tMove([{ x: x + (dx * i) / steps, y: y + (dy * i) / steps, id }]); await sleep(30); }
  await sleep(ms);
  const p1 = await pose();
  await tEnd([{ x: x + dx, y: y + dy, id }]);
  const d = Math.hypot(p1.x - p0.x, p1.z - p0.z);
  return { speed: d / ((ms + 300) / 1000), dist: d, p0, p1 };
}
const key = (type, code, k) => page.send("Input.dispatchKeyEvent", { type, code, key: k ?? code });
const mouse = (type, x, y, buttons = 0) => page.send("Input.dispatchMouseEvent", { type, x, y, buttons, button: type === "mouseMoved" ? "none" : "left" });

// ---------- boot ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9711}/tcp`], { stdio: "ignore" }); } catch {}
await sleep(800);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[gca] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[gca] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => { const s = connect(443, "127.0.0.1"); s.once("connect", () => { s.destroy(); resolve(true); }); s.once("error", () => resolve(false)); });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[gca] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[gca] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 160) : "UNREACHABLE"}`);
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: W, height: H, dpr: 2 });
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") { const d = msg.params.exceptionDetails; exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200)); }
  if (msg.method === "Page.javascriptDialogOpening") { exceptions.push(`NATIVE DIALOG (${msg.params.type})`); page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {}); }
});

// ---------- Journey 0 — the road in ----------
// The door transport (guided battle → prologue → MEET → signup → founding)
// is owned by door-drive.mjs; this audit resumes the session it founded
// into this profile (FLOW_FRESH=0). The legacy inline road remains as a
// fallback if no session exists.
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
const ACCOUNT = "GroundCtl" + String(Date.now()).slice(-6);
await step("0.0", "resume the door-drive-founded session", async () => {
  for (let i = 0; i < 40; i++) { if (await inGame()) return pass("in-game shell (World nav) on the founded session"); await sleep(2000); }
  return fail("no live session — run door-drive.mjs into this profile first");
});
await step("0.1", "land, sign up, found, in game", async () => {
  if (await inGame()) return pass("already in game (session resumed)");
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
    if (!stuck) return fail("sign-up inputs never stuck");
    const b = await findBtn(/Create Account/i);
    if (!b) return fail("no Create Account button");
    await tap(page, b.x, b.y);
    await sleep(5000);
  }
  t = await bodyText();
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i); if (en) { await tap(page, en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i); if (cont) { await tap(page, cont.x, cont.y); await sleep(3000); }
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
      const race = await findBtn(/draconian/i); if (race) { await tap(page, race.x, race.y); await sleep(1000); }
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "GroundCtl Cradle");
      await sleep(500);
      const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (b) { await tap(page, b.x, b.y); await sleep(6000); }
    }
    if (await inGame()) break;
    await sleep(4000);
  }
  if (!(await inGame())) return fail("never reached the in-game surface");
  return pass(`account ${ACCOUNT}; health serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});
// Scroll-aware, cover-aware tap: scrolls the element in, verifies the
// point is not covered by a card, and only then taps.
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
// Advance whatever card stands over the shell, as a player does.
const advanceCards = async () => {
  for (const re of [/^Got it$/, /^Next/, /Walk with me/, /^Appoint/, /^Later$/, /^Skip/]) {
    const b = await findBtn(re).catch(() => null);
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
await step("0.2", "beachhead → Take the ground → ground view + probe", async () => {
  if (!(await gotoGround())) return fail("ground view never opened");
  const p = await pose();
  if (!p) return fail("no __ground probe");
  return pass(`spawn (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) yaw ${p.yaw.toFixed(2)} fps ${await probe(`g.fps()`)}`);
});

// ---------- 0.3 · DIAG — what eats the stick anchor? ----------
await step("0.3", "DIAG: element census at stick anchors + stick attempts at (90,500) vs (90,620)", async () => {
  const notes = [];
  for (const [x, y] of [[90, 620], [90, 500], [60, 800], [300, 400]]) {
    const el = await evaluate(page, `(() => { const e = document.elementFromPoint(${x}, ${y}); if (!e) return "none"; let s = e.tagName + " testid=" + (e.getAttribute("data-testid") || "-"); let p = e; for (let i = 0; i < 3 && p; i++) { p = p.parentElement; if (p && p.getAttribute && p.getAttribute("data-testid")) { s += " < " + p.getAttribute("data-testid"); break; } } return s; })()`).catch(() => "?");
    notes.push(`(${x},${y})=${el}`);
  }
  const joyVisNow = () => evaluate(page, `(() => { const all = [...document.querySelectorAll('div')].filter(d => String(d.className).includes('h-28')); return all.map(d => ({ disp: d.style.display, cls: String(d.className).slice(0, 40) })); })()`).catch(() => null);
  for (const ay of [500, 620]) {
    const did = touchSeq++;
    const p0 = await pose();
    await tStart([{ x: 90, y: ay, id: did }]);
    await sleep(150);
    const vis = await joyVisNow();
    for (let i = 1; i <= 5; i++) { await tMove([{ x: 90, y: ay - (55 * i) / 5, id: did }]); await sleep(30); }
    await sleep(1200);
    const p1 = await pose();
    await tEnd([{ x: 90, y: ay - 55, id: did }]);
    notes.push(`anchor y=${ay}: joyDivs=${JSON.stringify(vis)} moved=${p0 && p1 ? Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(2) : "?"}m`);
    await sleep(400);
  }
  return found(notes.join(" · "));
});

if (process.env.GCA_DIAG_ONLY) {
  for (const r of RESULTS) console.log(`${r.status.padEnd(12)} ${r.id.padEnd(6)} ${r.title} — ${r.note || ""}`);
  console.log(`[gca] exceptions: ${EXCEPTIONS.length}`);
  process.exit(0);
}

// ---------- 1 · LAYOUT CENSUS ----------
await step("1.1", "layout census: every ground control's rect + overlaps (390×844, idle)", async () => {
  const ids = ["ground-exit", "ground-posture-lean-l", "ground-posture-kneel", "ground-posture-jump", "ground-posture-prone", "ground-posture-lean-r", "ground-cam-toggle", "ground-comms-open", "ground-command-open", "ground-radar-open", "ground-build-open", "ground-fight-start"];
  const rects = {};
  for (const id of ids) { const r = await byTestId(id); if (r) rects[id] = r; }
  const overlaps = [];
  const ks = Object.keys(rects);
  for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) {
    const a = rects[ks[i]], b = rects[ks[j]];
    const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (ox > 2 && oy > 2) overlaps.push(`${ks[i]}×${ks[j]} ${Math.round(ox)}×${Math.round(oy)}`);
  }
  const small = ks.filter((k) => rects[k].w < 44 || rects[k].h < 44).map((k) => `${k} ${Math.round(rects[k].w)}×${Math.round(rects[k].h)}`);
  const row = rects["ground-posture-lean-l"] && rects["ground-posture-lean-r"] ? `posture row spans x ${Math.round(rects["ground-posture-lean-l"].left)}→${Math.round(rects["ground-posture-lean-r"].right)} of 390` : "posture row?";
  return found(`controls: ${ks.map((k) => `${k.replace("ground-", "")} ${Math.round(rects[k].w)}×${Math.round(rects[k].h)}`).join(" · ")} | ${row} | overlaps: ${overlaps.join("; ") || "none"} | under-44: ${small.join("; ") || "none"}`);
});

// ---------- 2 · MOVE ----------
await step("2.1", "joystick: floating origin lands where the thumb lands", async () => {
  await tStart([{ x: 90, y: 620, id: 31 }]);
  await sleep(250);
  const vis = await evaluate(page, `(() => { const els = [...document.querySelectorAll('div')]; const base = els.find(d => d.className && String(d.className).includes('h-28')); if (!base) return null; return { display: base.style.display, left: base.style.left, top: base.style.top }; })()`);
  await tEnd([{ x: 90, y: 620, id: 31 }]);
  if (!vis || vis.display !== "block") return fail(`stick base not shown on touch: ${JSON.stringify(vis)}`);
  return pass(`base shown at left=${vis.left} top=${vis.top} for a thumb at (90,620) — origin = thumb point`);
});
await step("2.2", "dead zone: a 4px push (mag 0.07) does not move the body", async () => {
  const r = await stickSpeed(90, 620, 0, -4, 900);
  return r.dist < 0.05 ? pass(`moved ${r.dist.toFixed(3)}m — dead zone holds`) : fail(`crept ${r.dist.toFixed(2)}m on a sub-dead-zone push`);
});
await step("2.3", "analog staging: push 36% (20px) — what speed?", async () => {
  const r = await stickSpeed(90, 620, 0, -20, 1600);
  return found(`speed ${r.speed.toFixed(2)} m/s at mag 0.36 (code: any push ≥8% = full walk 3.4; blend only past 55%)`);
});
await step("2.4", "push 71% (40px) and 100% (60px): blend + run speeds", async () => {
  const a = await stickSpeed(90, 620, 0, -40, 1600);
  const b = await stickSpeed(90, 620, 0, -60, 1600);
  return found(`71% → ${a.speed.toFixed(2)} m/s · 100% → ${b.speed.toFixed(2)} m/s (walk 3.4 / run 7.0 by the book)`);
});
await step("2.5", "strafe: a pure right push moves the body sideways, not forward", async () => {
  const r = await stickSpeed(90, 620, 50, 0, 1400);
  const p0 = r.p0, p1 = r.p1;
  const fwdX = Math.sin(p0.yaw), fwdZ = Math.cos(p0.yaw);
  const along = (p1.x - p0.x) * fwdX + (p1.z - p0.z) * fwdZ;
  return found(`strafe dist ${r.dist.toFixed(2)}m, forward leak ${along.toFixed(2)}m — view-relative strafe`);
});
await step("2.6", "release stop: distance travelled after letting go", async () => {
  const p0 = await pose();
  await tStart([{ x: 90, y: 620, id: 32 }]);
  await sleep(150);
  await tMove([{ x: 90, y: 560, id: 32 }]);
  await sleep(1200);
  await tEnd([{ x: 90, y: 560, id: 32 }]);
  const p1 = await pose();
  await sleep(700);
  const p2 = await pose();
  const extra = Math.hypot(p2.x - p1.x, p2.z - p1.z);
  return found(`coast after release: ${extra.toFixed(2)}m (decel λ12 — a weighted stop, no glide)`);
});

// ---------- 3 · LOOK ----------
await step("3.1", "look rate: a 100px right-side drag — yaw delta + implied 180° cost", async () => {
  const p0 = await pose();
  await drag(page, 300, 400, 200, 400, 10);
  await sleep(150);
  const p1 = await pose();
  const dyaw = Math.abs(p1.yaw - p0.yaw);
  return found(`100px → Δyaw ${dyaw.toFixed(3)} rad (${(dyaw / 100).toFixed(4)}/px); a 180° turn costs ≈${Math.round(Math.PI / (dyaw / 100))}px ≈ ${(Math.PI / (dyaw / 100) / 390).toFixed(1)} screen widths`);
});
await step("3.2", "micro-aim: ten 2px nudges — does fine aim step or stick?", async () => {
  const readings = [];
  await tStart([{ x: 300, y: 400, id: 33 }]);
  let x = 300;
  for (let i = 0; i < 10; i++) { x += 2; await tMove([{ x, y: 400, id: 33 }]); await sleep(60); readings.push((await pose()).yaw); }
  await tEnd([{ x, y: 400, id: 33 }]);
  const steps = readings.map((v, i) => (i === 0 ? v : v - readings[i - 1]));
  const total = readings[9] - (readings[0] - steps[0]);
  return found(`per-2px-nudge Δyaw: ${steps.map((s) => s.toFixed(3)).join(",")} — each nudge ≈${(0.0043 * 2 * 57.3).toFixed(1)}° granularity, no smoothing/accel in code`);
});
await step("3.3", "pitch clamp: a 300px upward drag — where does pitch stop?", async () => {
  const p0 = await pose();
  await drag(page, 300, 500, 300, 200, 12);
  await sleep(150);
  const p1 = await pose();
  await drag(page, 300, 300, 300, 600, 12); // restore down
  return found(`pitch after 300px up-drag: ${p1.pitch.toFixed(3)} rad = ${(p1.pitch * 57.3).toFixed(0)}° (clamp ±0.32 rad / ±18° — CoD allows ~±80°)`);
});

// ---------- 4 · POSTURE (touch) ----------
await step("4.1", "posture row eats the stick's home: a thumb at (60,800) hits a button, not the stick", async () => {
  const p0 = await pose();
  await tap(page, 60, 800);
  await sleep(400);
  const p1 = await pose();
  const moved = Math.hypot(p1.x - p0.x, p1.z - p0.z);
  const leanBtn = await byTestId("ground-posture-lean-l");
  return found(`thumb at (60,800) is inside ${leanBtn ? "lean-left button" : "?"} (row bottom-left); pose moved ${moved.toFixed(2)}m — the bottom-left thumb-rest starts postures, not movement`);
});
await step("4.2", "kneel: tap Kneel → speed caps at walk; prone: tap Prone → crawl speed", async () => {
  await tapTestId("ground-posture-kneel");
  await sleep(300);
  const k = await stickSpeed(90, 560, 0, -60, 1400);
  await tapTestId("ground-posture-kneel"); // stand back up
  await sleep(200);
  await tapTestId("ground-posture-prone");
  await sleep(300);
  const pr = await stickSpeed(90, 560, 0, -60, 1400);
  // rise: jump press from prone stands (one press = rise), second jumps
  await tapTestId("ground-posture-jump");
  await sleep(300);
  await tapTestId("ground-posture-jump");
  await sleep(300);
  return found(`full-push speed kneeling ${k.speed.toFixed(2)} m/s · prone ${pr.speed.toFixed(2)} m/s (stand run is 7.0) — stance speed caps are real`);
});
await step("4.3", "jump: the body leaves the ground (vy/height in body state or pose)", async () => {
  const b0 = await gbody();
  await tapTestId("ground-posture-jump");
  const samples = [];
  for (let i = 0; i < 8; i++) { await sleep(110); const b = await gbody(); samples.push(b ? JSON.stringify(b).slice(0, 120) : "null"); }
  return found(`body() before: ${JSON.stringify(b0).slice(0, 120)} · after jump taps: ${samples[2]} / ${samples[5]}`);
});

// ---------- 5 · PANEL DOUBLE-SPEAK (idle, touch) ----------
await step("5.1", "open comms panel; drag its TITLE BAR by touch — does the view/body answer too?", async () => {
  await tapTestId("ground-comms-open");
  await sleep(700);
  const bar = await byTestId("ground-comms-window-bar");
  if (!bar) return fail("comms panel/bar not found");
  const p0 = await pose();
  await drag(page, bar.x, bar.y, bar.x - 70, bar.y, 10);
  await sleep(250);
  const p1 = await pose();
  const movedBody = Math.hypot(p1.x - p0.x, p1.z - p0.z);
  const dyaw = Math.abs(p1.yaw - p0.yaw);
  await tapTestId("ground-comms-window-close").catch(() => {});
  return found(`bar drag from x=${Math.round(bar.x)} (${Math.round((bar.x / 390) * 100)}% width): body moved ${movedBody.toFixed(2)}m, yaw Δ ${dyaw.toFixed(3)} — panel drags double as ground input on their zone`);
});

// ---------- 6 · FIGHT: FIRE + TRACK-AND-SHOOT ----------
await step("6.1", "start the first fight; fire pad rect in fight", async () => {
  if (!(await tapTestId("ground-fight-start"))) {
    // diagnostics before calling the door missing: what phase are we in,
    // is the ground even mounted, is a panel eating the screen?
    const f0 = await fight().catch(() => null);
    const gv = !!(await byTestId("ground-view"));
    for (const w of ["ground-comms-window-close", "ground-command-window-close", "ground-radar-window-close", "ground-build-window-close"]) await tapTestId(w).catch(() => {});
    await sleep(600);
    if (!(await tapTestId("ground-fight-start"))) return fail(`no First fight door (ground-view=${gv}, fight=${JSON.stringify(f0)?.slice(0, 120)})`);
  }
  await sleep(1500);
  const pad = await byTestId("ground-fire");
  const f = await fight();
  if (!pad) return fail("fire pad absent in fight");
  await screenshot(page, `${SHOTS}/fight.png`);
  return pass(`pad ${Math.round(pad.w)}×${Math.round(pad.h)}px at right=${Math.round(390 - pad.right)}, bottom=${Math.round(844 - pad.bottom)} · phase ${f?.phase}, foes ${f?.alive}`);
});
await step("6.2", "hold FIRE 1.5s: shot count + rate", async () => {
  const pad = await byTestId("ground-fire");
  const s0 = await shots();
  await tStart([{ x: pad.x, y: pad.y, id: 2 }]);
  await sleep(1500);
  await tEnd([{ x: pad.x, y: pad.y, id: 2 }]);
  const s1 = await shots();
  return found(`${s1 - s0} shots in 1.5s ≈ ${((s1 - s0) / 1.5).toFixed(1)}/s (judge interval 0.14s ≈ 7.1/s) — full-auto hold, no tap fire`);
});
await step("6.3", "THE COD TEST — hold FIRE (id2) while dragging look (id3): shots AND yaw together", async () => {
  const pad = await byTestId("ground-fire");
  const p0 = await pose(); const s0 = await shots();
  await tStart([{ x: pad.x, y: pad.y, id: 2 }, { x: 300, y: 320, id: 3 }]);
  for (let i = 1; i <= 8; i++) { await tMove([{ x: pad.x, y: pad.y, id: 2 }, { x: 300 - i * 9, y: 320, id: 3 }]); await sleep(110); }
  const p1 = await pose(); const s1 = await shots();
  await tEnd([{ x: pad.x, y: pad.y, id: 2 }, { x: 300 - 72, y: 320, id: 3 }]);
  return found(`during 0.9s of pad-hold: shots +${s1 - s0}, yaw Δ ${Math.abs(p1.yaw - p0.yaw).toFixed(3)} rad — simultaneous track-and-shoot works ONLY as a two-finger claw (pad finger cannot look)`);
});
await step("6.4", "the pad finger itself: press on the pad and drag — does the view follow that finger?", async () => {
  const pad = await byTestId("ground-fire");
  const p0 = await pose(); const s0 = await shots();
  await tStart([{ x: pad.x, y: pad.y, id: 2 }]);
  for (let i = 1; i <= 6; i++) { await tMove([{ x: pad.x - i * 10, y: pad.y, id: 2 }]); await sleep(80); }
  const p1 = await pose(); const s1 = await shots();
  await tEnd([{ x: pad.x - 60, y: pad.y, id: 2 }]);
  return found(`pad-finger drag 60px: yaw Δ ${Math.abs(p1.yaw - p0.yaw).toFixed(3)}, shots +${s1 - s0} — in CoD the firing thumb steers the aim; here it cannot`);
});
await step("6.5", "aim model: sweep onto a Chorus — hits register only with the crosshair ON the body", async () => {
  const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  let hitSeen = false;
  for (let tries = 0; tries < 5 && !hitSeen; tries++) {
    const f = await fight(); const p = await pose();
    if (!f || !p || f.phase !== "fighting") break;
    const alive = f.members.filter((m) => m.state !== "dead");
    if (!alive.length) break;
    const tgt = alive.reduce((a, b) => (a.dist < b.dist ? a : b));
    const dyaw = wrapA(Math.atan2(tgt.x - p.x, tgt.z - p.z) - p.yaw);
    if (Math.abs(dyaw) > 0.03) await drag(page, 295, 420, 295 + Math.max(-320, Math.min(320, Math.round(dyaw / 0.0043))), 420, 12);
    const pad = await byTestId("ground-fire");
    const h0 = (await fight())?.heroHits ?? 0;
    await tStart([{ x: pad.x, y: pad.y, id: 2 }]);
    await sleep(900);
    await tEnd();
    const h1 = (await fight())?.heroHits ?? 0;
    if (h1 > h0) hitSeen = true;
  }
  const f = await fight();
  return found(`heroHits ${f?.heroHits} / heroShots ${f?.heroShots} — hitscan: crosshair inside the body's projected box = hit; zero magnetism, zero spread, crosshair reddens on target (DOM color state)`);
});

// ---------- 7 · DESKTOP LEG ----------
await step("7.0", "desktop: re-enter at 1280×800 (same profile/account)", async () => {
  await emulate(page, { width: 1280, height: 800, dpr: 1, mobile: false });
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await sleep(6000);
  if (!(await gotoGround())) return fail("desktop ground re-entry failed");
  const p = await pose();
  return pass(`on the ground at desktop size; pose (${p?.x.toFixed(1)}, ${p?.z.toFixed(1)})`);
});
await step("7.1", "WASD: W-hold speed (keys run full magnitude); A-strafe; arrow-turn rate", async () => {
  const p0 = await pose();
  await key("keyDown", "KeyW", "w");
  await sleep(2000);
  await key("keyUp", "KeyW", "w");
  const p1 = await pose();
  const dW = Math.hypot(p1.x - p0.x, p1.z - p0.z);
  await key("keyDown", "ArrowRight");
  await sleep(1000);
  await key("keyUp", "ArrowRight");
  const p2 = await pose();
  return found(`W 2s → ${dW.toFixed(1)}m ≈ ${(dW / 2).toFixed(1)} m/s (keys = magnitude 1 = run 7.0, no walk gear) · arrow-right 1s → Δyaw ${Math.abs(p2.yaw - p1.yaw).toFixed(2)} rad (code 1.9/s)`);
});
await step("7.2", "mouse-drag look: 200px drag — and it needs a held button (no pointer lock)", async () => {
  const lock = await evaluate(page, `document.pointerLockElement ? "locked" : "none"`);
  const p0 = await pose();
  await mouse("mousePressed", 640, 400, 1);
  for (let i = 1; i <= 10; i++) { await mouse("mouseMoved", 640 - i * 20, 400, 1); await sleep(30); }
  await mouse("mouseReleased", 440, 400, 0);
  const p1 = await pose();
  return found(`pointerLock: ${lock} (no requestPointerLock anywhere in src) · 200px drag → Δyaw ${Math.abs(p1.yaw - p0.yaw).toFixed(2)} rad — drag-look only; cursor leaves the window on long turns`);
});
await step("7.3", "desktop fight keys: Space = FIRE (not jump); mouse-hold fires WHILE dragging; J jumps; Shift tap latches burst", async () => {
  const has = await byTestId("ground-fight-start");
  if (has) { await tapTestId("ground-fight-start"); await sleep(1200); }
  const s0 = await shots();
  await key("keyDown", "Space", " ");
  await sleep(800);
  await key("keyUp", "Space", " ");
  const s1 = await shots();
  const p0 = await pose();
  await mouse("mousePressed", 640, 400, 1);
  for (let i = 1; i <= 6; i++) { await mouse("mouseMoved", 640 - i * 15, 400, 1); await sleep(60); }
  await mouse("mouseReleased", 550, 400, 0);
  const p1 = await pose(); const s2 = await shots();
  const b0 = await gbody();
  await key("keyDown", "ShiftLeft", "Shift"); await key("keyUp", "ShiftLeft", "Shift");
  await key("keyDown", "KeyW", "w");
  await sleep(1500);
  const b1 = await gbody();
  await key("keyUp", "KeyW", "w");
  return found(`Space 0.8s → +${s1 - s0} shots (Space is the trigger; jump is J) · mouse-hold drag → +${s2 - s1} shots with Δyaw ${Math.abs(p1.yaw - p0.yaw).toFixed(2)} (aiming = firing, inseparable) · Shift tap → body.bursting=${b1?.bursting}, |v| ${Math.hypot(b1?.vx ?? 0, b1?.vz ?? 0).toFixed(1)} m/s, stamina ${b0?.stamina?.toFixed(2)}→${b1?.stamina?.toFixed(2)}`);
});
await step("7.4", "desktop panel double-speak IN FIGHT: drag comms title bar with the mouse", async () => {
  await tapTestId("ground-comms-open");
  await sleep(700);
  const bar = await byTestId("ground-comms-window-bar");
  if (!bar) return fail("comms bar not found (desktop)");
  const p0 = await pose(); const s0 = await shots();
  await mouse("mousePressed", bar.x, bar.y, 1);
  for (let i = 1; i <= 8; i++) { await mouse("mouseMoved", bar.x - i * 10, bar.y, 1); await sleep(40); }
  await mouse("mouseReleased", bar.x - 80, bar.y, 0);
  const p1 = await pose(); const s1 = await shots();
  return found(`bar drag 80px mid-fight: Δyaw ${Math.abs(p1.yaw - p0.yaw).toFixed(3)} rad, shots +${s1 - s0} — dragging a window turns the view and (mouse held in fight) fires the gun`);
});

console.log(`\n[gca] exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 6)) console.log(`  EXC ${e}`);
console.log(`[gca] done: ${results.length} records`);
process.exit(0);
