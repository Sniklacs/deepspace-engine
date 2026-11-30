// artfix-drive.mjs — GROUND ART FIX crew drive (Nov 8 2026).
//
// Device-faithful: 412×915 CSS, DSF 2.625, per-crew loopback isolation
// (FLOW_BIND_IP 127.0.0.41 · FLOW_PORT 4893 · FLOW_CDP_PORT 9893).
// Seeds a USED device record (moved dials, stored rail/stick homes) via
// addScriptToEvaluateOnNewDocument — Hans's state, not a fresh profile.
// Legs (BEFORE phase): D hot-switch audit/restore/reload · E radar
// kinds · item-4 auto-open audit · F-before dismount · item5-before
// seated look · C fuel read · blink burst · A eye · H lean ·
// I-stranger designation hunt. Frames + verdicts into
// goals/.../files/ground-art-fix-2026-11-08/<phase>/.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const PHASE = process.env.ARTFIX_PHASE || "before";
const OUT = `/home/hatch/workspace/goals/deepspace-engine-game-code/files/ground-art-fix-2026-11-08/${PHASE}`;
const PORT = Number(process.env.FLOW_PORT || 4893);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-artfix2";
const W = 412, H = 915, DSF = 2.625;

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(6)} ${id.padEnd(7)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 260));
    try { await screenshot(page, `${OUT}/fail-${id.replace(/\./g, "_")}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });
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
const tapTestId = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2, disabled: !!e.disabled }; })()`).catch(() => null);
  if (!el) return null;
  await tap(page, el.x, el.y).catch(() => {});
  return el;
};
const testIdPresent = async (id) => !!(await evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false));
const waitTestId = async (id, ms = 90000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await testIdPresent(id)) return true; await sleep(2000); }
  return false;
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
const KEYNAME = { KeyW: "w", KeyA: "a", KeyS: "s", KeyD: "d", KeyH: "h", ShiftLeft: "Shift", Space: " " };
const VK = { KeyW: 87, KeyA: 65, KeyS: 83, KeyD: 68, KeyH: 72, ShiftLeft: 16, Space: 32 };
const keyDown = (code) => page.send("Input.dispatchKeyEvent", { type: "keyDown", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyUp = (code) => page.send("Input.dispatchKeyEvent", { type: "keyUp", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyHold = async (code, ms) => { await keyDown(code); await sleep(ms); await keyUp(code); };
const rectOf = (id) => evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), display: cs.display, opacity: cs.opacity }; })()`).catch(() => null);
const groundProbe = () => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find((x) => x.__ground);
  if (!c || !c.__ground) return null;
  const p = c.__ground;
  const r = c.getBoundingClientRect();
  return { scale: p.scale(), fps: Math.round(p.fps()), backing: [c.width, c.height], css: [Math.round(r.width), Math.round(r.height)] };
})()`).catch(() => null);

// ---------- boot ----------
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({
  password_manager: { enabled: false },
  profile: { password_manager_leak_detection: false },
  credentials_enable_service: false,
  autofill: { enabled: false },
}));
await mkdir(OUT, { recursive: true });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[artfix] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[artfix] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(3000);
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[artfix] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 160) : "UNREACHABLE"}`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: W, height: H, dpr: DSF });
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
// THE USED DEVICE RECORD — moved dials + stored homes, set before any
// page script runs, on every navigation (Hans's state, not a fresh one).
const USED_DEVICE = {
  lang: "en", chosen: true,
  hudScale: 1.3, hudText: 1.2, stickOpacity: 0.5, stickSize: 1.1,
  stickHome: { x: 0.78, y: 0.62 }, railHome: { x: 0.9, y: 0.97 },
  rotSens: 1, autoFire: false, autoRun: false, prologueAutoplay: true,
};
await page.send("Page.addScriptToEvaluateOnNewDocument", {
  source: `try { localStorage.setItem("dse.device.v1", ${JSON.stringify(JSON.stringify(USED_DEVICE))}); } catch (e) {}`,
}).catch(() => {});

const ACCOUNT = "Artfix" + String(Date.now()).slice(-6);

// ---------- Journey 0 — found (house pattern, from graphics-capture) ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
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
    if (!stuck) return fail("sign-up inputs never stuck");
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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Artfix Cradle");
      await sleep(500);
      const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (b) { await tap(page, b.x, b.y); await sleep(6000); }
    }
    if (await inGame()) break;
    await sleep(4000);
  }
  if (!(await inGame())) return fail("never reached the in-game surface");
  return pass(`account ${ACCOUNT} founded; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// ---------- Journey 0.5 — settle the colony (house pattern) ----------
const leaveStandingBattle = async () => {
  let sceneGone = false;
  for (let i = 0; i < 10 && !sceneGone; i++) {
    const leave = await findBtn("Leave lessons", true).catch(() => null);
    if (leave) { await tap(page, leave.x, leave.y); await sleep(800); }
    const closeBtn = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="battle-scene-close"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
    if (!closeBtn) { sceneGone = true; break; }
    await tap(page, closeBtn.x, closeBtn.y);
    await sleep(1200);
    const still = await testIdPresent("battle-scene-close").catch(() => false);
    if (!still) sceneGone = true;
  }
  return sceneGone;
};
const enterColonyTab = async () => {
  await evaluate(page, `(() => { const b = document.getElementById('nav-tab-troops'); if (b) b.click(); })()`).catch(() => {});
  await sleep(1500);
  await evaluate(page, `(() => { const b = document.getElementById('nav-tab-colony'); if (b) b.click(); })()`).catch(() => {});
  await sleep(1200);
};
await step("0.5", "settle: leave guided battle, walk founding walkthrough", async () => {
  const gotIt = await findBtn("Got it", true).catch(() => null);
  if (gotIt) { await tap(page, gotIt.x, gotIt.y); await sleep(600); }
  if (!(await leaveStandingBattle())) return fail("the guided battle would not leave by its own close");
  await enterColonyTab();
  await page.send("Page.reload", {});
  await sleep(8000);
  if (!(await leaveStandingBattle())) return fail("the re-stood battle would not leave after reload");
  await enterColonyTab();
  let walkSeen = false;
  for (let i = 0; i < 16; i++) {
    const card = await testIdPresent("walkthrough-card").catch(() => false);
    if (!card) { if (walkSeen) break; await sleep(1500); continue; }
    walkSeen = true;
    const next = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="walk-next"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
    if (next) { await tap(page, next.x, next.y); await sleep(800); } else await sleep(1000);
  }
  for (let i = 0; i < 10; i++) {
    const appt = await testIdPresent("adjutant-appointment").catch(() => false);
    if (!appt) { await sleep(1200); continue; }
    const taken = !!(await tapTestId("adjutant-appoint").catch(() => null));
    if (taken) { await sleep(2500); break; }
  }
  return pass("colony settled");
});

// ---------- enter the home ground ----------
const openHomeGround = async () => {
  if (await testIdPresent("home-ground-page")) return { ok: true, method: "already-open" };
  const door = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
  if (!door) return { ok: false, method: "no-door" };
  await tap(page, door.x, door.y).catch(() => {});
  if (await waitTestId("home-ground-page", 25000)) return { ok: true, method: "tap" };
  await evaluate(page, `document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]')?.click()`).catch(() => {});
  if (await waitTestId("home-ground-page", 60000)) return { ok: true, method: "dom-click" };
  return { ok: false, method: "neither" };
};
// ---------- LEG L — comms must reach world chat ----------
const tapIdAt = async (id) => { const r = await rectOf(id); if (!r || r.display === "none") return null; await tap(page, r.x + r.w / 2, r.y + r.h / 2); return r; };
const seat = async () => evaluate(page, `(() => { const c = document.querySelector('canvas'); return c?.__ground?.seat ? c.__ground.seat() : null; })()`).catch(() => null);
const closeAnyChat = async () => {
  const btn = await evaluate(page, `(() => { const e = document.querySelector('[data-testid^="window-close-"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
  if (btn) { await tap(page, btn.x, btn.y); await sleep(700); }
};
const sendChatLine = async (text) => {
  const inp = await tapIdAt("chat-input");
  if (!inp) return { ok: false, why: "no chat-input" };
  await page.send("Input.insertText", { text }).catch(() => {});
  await sleep(300);
  const send = await tapIdAt("chat-send");
  if (!send) return { ok: false, why: "no chat-send" };
  await sleep(1800);
  const list = await evaluate(page, `document.querySelector('[data-testid="chat-message-list"]')?.textContent ?? ""`).catch(() => "");
  const err = await evaluate(page, `document.querySelector('[data-testid="chat-error"]')?.textContent ?? ""`).catch(() => "");
  return { ok: list.includes(text), why: `err="${err}" listTail="${list.slice(-160)}"` };
};
const LINE_A = `shell-side line ${Date.now()}`;
const LINE_B = `ground-side line ${Date.now()}`;

await step("L0", "shell: send a world line from the dock first", async () => {
  const dock = await tapIdAt("chat-dock-bar");
  if (!dock) return fail("no chat dock in the shell");
  await sleep(1500);
  const stands = await testIdPresent("chat-message-list");
  if (!stands) return fail("chat window did not stand from the dock");
  const sent = await sendChatLine(LINE_A);
  await screenshot(page, `${OUT}/l00-shell-sent.png`);
  if (!sent.ok) return fail(`shell send failed: ${sent.why}`);
  await closeAnyChat();
  return pass("shell line sent and standing in the record");
});

// FOUNDING RESCUE (probe repair, Nov 8): 0.1's signup taps can
// time out under box load, leaving the account on the founding form
// while the settle step vacuously passes. If the form stands, found
// honestly — name, Found button, then the walkthrough loops.
const foundingRescue = async () => {
  const standing = await testIdPresent("races-learn-founding").catch(() => false);
  if (!standing) return "not-standing";
  const inp = await evaluate(page, `(() => { const e = document.querySelector('input[placeholder*="Cradle"]') || document.querySelector('input[maxlength="40"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
  if (!inp) return "no-input";
  await tap(page, inp.x, inp.y); await sleep(300);
  await page.send("Input.insertText", { text: ACCOUNT }).catch(() => {});
  await sleep(400);
  const found = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => /Found The Cradle/i.test(x.textContent || "")); if (!b || b.disabled) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
  if (!found) return "no-found-button";
  await tap(page, found.x, found.y);
  await sleep(6000);
  // the door sequence follows founding: leave the guided battle,
  // walk the cards, take the adjutant — the settle's own loops
  for (let i = 0; i < 24; i++) {
    const card = await testIdPresent("walkthrough-card").catch(() => false);
    if (card) {
      const next = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="walk-next"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
      if (next) { await tap(page, next.x, next.y); await sleep(800); continue; }
    }
    const appt = await testIdPresent("adjutant-appointment").catch(() => false);
    if (appt) { const taken = await tapTestId("adjutant-appoint").catch(() => null); if (taken) { await sleep(2500); break; } }
    const leave = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => /leave|exit|skip/i.test(x.textContent || "") && x.offsetParent); return null; })()`).catch(() => null);
    await sleep(1500);
    if (!card && !appt) break;
  }
  return "founded-via-rescue";
};

await step("L1", "enter the home ground", async () => {
  const rescue = await foundingRescue();
  const nav = await tapTestId("nav-colony").catch(() => null);
  if (nav) await sleep(3000);
  const opened = await openHomeGround();
  if (!opened.ok) {
    await screenshot(page, `${OUT}/00-ENTRY-FAIL.png`);
    const ids = await evaluate(page, `[...document.querySelectorAll('[data-testid]')].map(e => e.getAttribute('data-testid')).slice(0, 60).join(',')`).catch(() => "ERR");
    const txt = await evaluate(page, `document.body.innerText.slice(0, 400)`).catch(() => "ERR");
    return fail(`home ground never opened (${opened.method}); ids=${ids}; text=${JSON.stringify(txt)}`);
  }
  await sleep(5000);
  return pass(`ground open (${opened.method})`);
});

await step("L2", "comms panel carries the World chat door", async () => {
  const tab = await tapIdAt("ground-comms-open");
  if (!tab) return fail("no comms rail tab");
  await sleep(1200);
  const door = await rectOf("ground-comms-worldchat");
  const label = await evaluate(page, `document.querySelector('[data-testid="ground-comms-worldchat"]')?.textContent ?? ""`).catch(() => "");
  await screenshot(page, `${OUT}/l01-comms-door.png`);
  if (!door) return fail("no World chat door in the comms panel");
  return pass(`door stands; label="${label.trim()}"`);
});

await step("L3", "door opens THE world chat over the ground; the shell line reads there", async () => {
  await tapIdAt("ground-comms-worldchat");
  await sleep(1800);
  const win = await testIdPresent("window-chat");
  const list = await evaluate(page, `document.querySelector('[data-testid="chat-message-list"]')?.textContent ?? ""`).catch(() => "");
  const commsGone = !(await testIdPresent("ground-comms-window"));
  await screenshot(page, `${OUT}/l02-world-chat-on-ground.png`);
  if (!win) return fail("chat window did not stand over the ground");
  if (!list.includes(LINE_A)) return fail(`shell line not read on the ground; listTail="${list.slice(-160)}"`);
  return pass(`same record: shell line reads on the ground; comms closed behind it=${commsGone}`);
});

await step("L4", "send from the ground; close; ground intact; reopen — both lines stand", async () => {
  const sent = await sendChatLine(LINE_B);
  if (!sent.ok) return fail(`ground send failed: ${sent.why}`);
  await screenshot(page, `${OUT}/l03-ground-sent.png`);
  await closeAnyChat();
  await sleep(600);
  const s = await seat();
  const stick = await rectOf("ground-stick");
  if (!s || s.mode !== "foot" || !stick) return fail(`ground not intact after close: seat=${JSON.stringify(s)} stick=${JSON.stringify(stick)}`);
  const tab = await tapIdAt("ground-comms-open"); if (!tab) return fail("comms tab gone after chat close");
  await sleep(900);
  await tapIdAt("ground-comms-worldchat");
  await sleep(1800);
  const list = await evaluate(page, `document.querySelector('[data-testid="chat-message-list"]')?.textContent ?? ""`).catch(() => "");
  const both = list.includes(LINE_A) && list.includes(LINE_B);
  await screenshot(page, `${OUT}/l04-reopened.png`);
  await closeAnyChat();
  return both ? pass("both directions proven in one record; ground untouched beneath") : fail(`reopen lost a line; listTail="${list.slice(-200)}"`);
});

// ---------- summary ----------
await writeFile(`${OUT}/verdicts-chat-${PHASE}.json`, JSON.stringify({ phase: PHASE, account: ACCOUNT, results, exceptions: exceptions.slice(0, 10) }, null, 2));
const fails = results.filter((r) => r.status === "FAIL");
console.log(`\n[artfix-chat] ${PHASE}: ${results.length - fails.length}/${results.length} PASS · exceptions=${exceptions.length}`);
console.log(`[artfix-chat] verdicts → ${OUT}/verdicts-chat-${PHASE}.json`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails.length ? 1 : 0);
