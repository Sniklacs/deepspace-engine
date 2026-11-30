// chat-channel-drive.mjs — CHAT CHANNEL LOAD crew (Nov 23 2026).
//
// The owner photographed his World tab dead: a red "The channel did not
// load." banner over his Nov 13 history. Root cause (proven headlessly in
// chat-tests/chat-sync-verify.ts): chatSync resolves the player's Covenant
// from their saves, and the old resolver threw on a scarred alliance
// record (no member list) — rejecting EVERY sync for that account while
// worldFeed stayed healthy.
//
// This drive proves the fix ON GLASS, DESKTOP viewport (1280×800, the
// owner's laptop class), mouse only: seed the incident shape (account
// "chatvet", alliance record with NO members, two Nov 13 world lines) →
// log in → open Chat from the dock → the World channel LOADS (both seeded
// lines, no banner) → send a line from the composer and watch it land →
// the Covenant tab degrades honestly ("not in a Covenant yet", never a
// hang) → the Rooms tab's list lands (chatLists shares the resolver).
//
// Own loopback 127.0.0.167 · CDP 9798 · dist port 4874. NO POUR.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

process.env.FLOW_CDP_PORT = "9798";
process.env.FLOW_BIND_IP = "127.0.0.167";
const { launchChrome, CDP, attachPage, evaluate, click } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-chat-channel/", import.meta.url).pathname;
const PORT = 4874;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-chat-channel";
const PW = "test1234";
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();

const exceptions = [];
const results = [];
let page;
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[cc] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
function note(name, detail = "") {
  results.push({ name, ok: false, detail: `NOT REACHED — ${detail}` });
  console.log(`[cc] NOTE  ${name} — NOT REACHED: ${detail}`);
}
const bodyText = () => evaluate(page, `document.body.innerText`);
const findBtn = (re, exact = false) => evaluate(page, `(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re}; const exact = ${exact ? "true" : "false"};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (exact ? x.textContent.trim() === re : re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 60), disabled: !!b.disabled };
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
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(800);
  }
  console.log(`[cc] waitFor TIMEOUT: ${label}`);
  return null;
}
const T = async (x, y) => { try { await click(page, x, y); } catch {} };
const testIdPresent = (id) => evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false);
const idPresent = (id) => evaluate(page, `!!document.getElementById("${id}")`).catch(() => false);
const auditEl = (testid) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${testid}"]');
  if (!el) return { present: false };
  const r = el.getBoundingClientRect();
  const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  return { present: true, cx: Math.round(cx), cy: Math.round(cy), w: Math.round(r.width), h: Math.round(r.height), inViewport: r.width > 0 && r.height > 0 && cx >= 0 && cy >= 0 && cx <= innerWidth && cy <= innerHeight };
})()`).catch(() => ({ present: false, error: true }));
const clickTestId = async (testid) => {
  const a = await auditEl(testid);
  if (!a.present || !a.inViewport) return a;
  await T(a.cx, a.cy);
  return a;
};
let shotIdx = 0;
async function shot(name) {
  shotIdx += 1;
  const p = `${SHOTS}${String(shotIdx).padStart(2, "0")}-${name}.png`;
  const s = await page.send("Page.captureScreenshot", { format: "png", fromSurface: true }).catch(() => null);
  if (s?.data) await writeFile(p, Buffer.from(s.data, "base64"));
  console.log(`[cc] shot ${p}`);
  return p;
}

// ---------- login (the seat drive's proven road, mouse clicks) ----------
async function loginAs(uname) {
  await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => null);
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
  for (let i = 0; i < 8; i++) {
    t = await bodyText();
    if (/Return to the Cradle/i.test(t)) break;
    const tab = await findBtn("Log In", true).catch(() => null);
    if (tab) await T(tab.x, tab.y);
    await sleep(1500);
  }
  for (let i = 0; i < 6; i++) {
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, uname);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PW);
    await sleep(500);
    const stuck = await evaluate(page, `(() => { const n = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const p = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!n && n.value === ${JSON.stringify(uname)} && !!p && p.value.length >= 4; })()`).catch(() => false);
    if (stuck) break;
  }
  const submit = await evaluate(page, `(() => {
    const bs = [...document.querySelectorAll('button')].filter(b => b.offsetParent && /enter|log ?in/i.test(b.textContent) && b.getBoundingClientRect().width > 150);
    const b = bs[bs.length - 1];
    if (!b) return null;
    b.scrollIntoView({ block: 'center', inline: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 40) };
  })()`).catch(() => null);
  if (!submit) return false;
  await T(submit.x, submit.y);
  const inShell = await waitFor(async () => {
    const tt = await bodyText().catch(() => "");
    if (/Incorrect password|No colony with that name/.test(tt)) return "bad-creds";
    const skip = await findBtn(/Skip to the Cradle/i).catch(() => null) || await findBtn(/SKIP INTRO/i).catch(() => null);
    if (skip) { await T(skip.x, skip.y); await sleep(1500); }
    return (await findBtn("World", true).catch(() => null)) ? true : null;
  }, 120000, "shell after login");
  return inShell === true;
}

// ---------- boot ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({
  password_manager: { enabled: false },
  profile: { password_manager_leak_detection: false },
  credentials_enable_service: false,
  autofill: { enabled: false },
}));
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT}/tcp`], { stdio: "ignore" }); } catch {}
await sleep(800);
execFileSync("bun", ["flow-check/chat-channel-seed.mjs"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, WORLD_ID: "draconians-world" } });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log(`[cc] building the current tree (bun x vite build, draconians world env)… head=${HEAD}`);
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[cc] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: "127.0.0.167" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(3000);
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
// DESKTOP: 1280×800 CSS, dpr 1, NOT mobile — the owner's laptop class.
await page.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false, screenWidth: 1280, screenHeight: 800 }).catch(() => {});
await page.send("Emulation.setTouchEmulationEnabled", { enabled: false }).catch(() => {});
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    const text = (d.exception?.description || d.text || "exception").slice(0, 200);
    exceptions.push(text);
    console.log(`[cc] LIVE-EXC: ${text}`);
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    exceptions.push(`NATIVE DIALOG (${msg.params.type}): ${(msg.params.message || "").slice(0, 120)}`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

// ---------- the legs ----------
try {
  const logged = await loginAs("chatvet");
  check("login", logged, "seeded scarred-save account (chatvet) through the real form, mouse clicks");
  if (!logged) throw new Error("login failed — legs unreachable");

  // The prologue plays at EVERY login (the owner's law) and covers the
  // shell: the dock bar is in the DOM beneath it, so a click aimed at the
  // dock lands on the prologue. Skip the prologue and wait until it is
  // GONE before touching anything. (Run-6 lesson.)
  const prologueGone = await waitFor(async () => {
    if (!(await testIdPresent("door-prologue"))) return true;
    // The door prologue's own controls, by testid: a begin tap (the
    // "hear the story" gate) may stand in front of the skip.
    if (await testIdPresent("door-prologue-begin")) await clickTestId("door-prologue-begin");
    await sleep(600);
    if (await testIdPresent("door-prologue-skip")) await clickTestId("door-prologue-skip");
    await sleep(1200);
    return null;
  }, 90000, "prologue dismissed");
  check("prologue-dismissed", !!prologueGone, "the every-login prologue is skipped and off the screen");

  // Open Chat from the dock bar.
  const dock = await waitFor(async () => (await testIdPresent("chat-dock-bar")) ? true : null, 60000, "chat dock bar");
  check("dock-bar", !!dock, "the chat dock bar stands in the shell");
  if (!dock) throw new Error("no dock bar — chat unreachable");
  // First-run cards (the adjutant's intro stands over the shell after
  // the prologue) can cover the dock: a click aimed at covered
  // coordinates lands on the card. Clear cards until the dock itself is
  // the element under its own center point.
  const dockHittable = () => evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="chat-dock-bar"]');
    if (!el) return false;
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!hit && (hit === el || el.contains(hit));
  })()`).catch(() => false);
  const dockClear = await waitFor(async () => {
    if (await dockHittable()) return true;
    const btns = await evaluate(page, `[...document.querySelectorAll('button')].filter(b => b.offsetParent && b.getBoundingClientRect().width > 0).map(b => (b.textContent || '').trim())`).catch(() => []);
    const pref = ["Skip", "✕", "×", "Close", "Skip to the Cradle", "Got it", "Next →", "Next", "Continue"];
    const pick = pref.find((p) => btns.includes(p)) || btns.find((t) => /skip|close|got it/i.test(t));
    if (pick) { const esc = pick.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); const b = await findBtn(new RegExp(`^${esc}$`, "i")).catch(() => null); if (b) await T(b.x, b.y); }
    return null;
  }, 90000, "dock uncovered");
  check("dock-uncovered", !!dockClear, "first-run cards cleared — the dock bar itself takes the click");
  if (!dockClear) throw new Error("dock bar stayed covered");
  const dockAudit = await clickTestId("chat-dock-bar");
  console.log(`[cc] dock click audit: ${JSON.stringify(dockAudit)}`);
  await sleep(3000);
  const domDump = await evaluate(page, `(() => {
    const all = [...document.querySelectorAll('[data-testid], [id], [role="dialog"]')];
    const hits = all.filter((e) => /chat|window/i.test(e.getAttribute('data-testid') || '') || /chat|window/i.test(e.id || '') || e.getAttribute('role') === 'dialog')
      .map((e) => ({ tag: e.tagName, testid: e.getAttribute('data-testid'), id: e.id || null, role: e.getAttribute('role'), visible: !!e.offsetParent }));
    return { hits: hits.slice(0, 30), bodyStart: document.body.innerText.slice(0, 300) };
  })()`).catch((e) => ({ error: String(e) }));
  console.log(`[cc] DOM after dock click: ${JSON.stringify(domDump).slice(0, 1200)}`);

  // The surface panel carries an id (chat-panel-<surface>), not a testid —
  // the tabs are the testid'd elements. (Run-5 lesson: probing for a
  // data-testid that never existed read as a dead window.)
  const panel = await waitFor(async () => (await idPresent("chat-panel-world")) ? true : null, 60000, "world panel");
  check("chat-window-open", !!panel, "the chat window opens on the World surface");
  if (!panel) throw new Error("chat window never opened");

  // THE LEG: the World channel loads for the scarred account — both seeded
  // lines on screen, and NO dead banner. Poll up to 30 s (the sync beat is 5 s).
  const loaded = await waitFor(async () => {
    const t = await bodyText().catch(() => "");
    return t.includes("Yep I really think about it") && t.includes("For the love of God help me") ? true : null;
  }, 30000, "world feed lines");
  const after = await bodyText().catch(() => "");
  const bannerDead = /The channel did not load/i.test(after);
  check("world-channel-loads", !!loaded && !bannerDead,
    loaded ? (bannerDead ? "lines rendered but the dead banner ALSO stands" : "both Nov 13 lines rendered, no banner") : "seeded lines never rendered");
  await shot("world-channel-loaded");

  // Send from the composer: the send path walks the same saves (name
  // resolution) and must land the line in the feed.
  const typed = await setInput(`document.querySelector('[data-testid="chat-input"]')`, "the channel lives again");
  if (typed) {
    await clickTestId("chat-send");
    const landed = await waitFor(async () => {
      const t = await bodyText().catch(() => "");
      return t.includes("the channel lives again") ? true : null;
    }, 20000, "sent line lands");
    check("world-send", !!landed, "a line sent from the scarred account appears in its own feed");
    await shot("world-send-landed");
  } else {
    note("world-send", "composer input not found");
  }

  // The window's teaching tooltips ("Drag here", then "Make it yours",
  // each with a "Got it") overlay the left half of the tab strip in
  // SEQUENCE — dismissing one reveals the next, and clicks aimed at the
  // World/Covenant tabs land on the card. The proactive adjutant also
  // pops a card ("I'm good" dismisses). So dismissal lives INSIDE the
  // wait: clear tips, re-click the tab, check — until it settles.
  // (Runs 7–8 lesson.)
  const dismissTips = async () => {
    const got = await findBtn(/^Got it$/i).catch(() => null);
    if (got) { await T(got.x, got.y); await sleep(600); return; }
    const imGood = await findBtn(/^I'm good$/i).catch(() => null);
    if (imGood) { await T(imGood.x, imGood.y); await sleep(600); }
  };

  // Covenant tab: the scarred record is skipped, so the honest answer is
  // "no Covenant" — a rendered state, never a hang or a banner.
  const cov = await waitFor(async () => {
    const sel = await evaluate(page, `document.querySelector('[data-testid="chat-tab-covenant"]')?.getAttribute('aria-selected')`).catch(() => null);
    if (sel === "true") {
      const panelText = await evaluate(page, `document.getElementById('chat-panel-covenant')?.innerText || ''`).catch(() => "");
      if (panelText && !/opening the channel/i.test(panelText)) return true;
      return null;
    }
    await dismissTips();
    await clickTestId("chat-tab-covenant");
    return null;
  }, 60000, "covenant tab settles");
  const covText = await bodyText().catch(() => "");
  check("covenant-tab-honest", !!cov && !/The channel did not load/i.test(covText),
    cov ? "the Covenant surface renders its honest state" : "the Covenant surface never settled");
  await shot("covenant-tab");

  // Rooms tab: chatLists shares the resolver (Promise.all) — before the fix
  // it rejected too and the list sat on "Opening the channel…" forever.
  // The directory's loaded state is the list OR its honest empty line
  // ("No rooms yet. Found the first one above.") — the <ul> only exists
  // when the account actually has rooms. (Run-7 lesson: demanding the
  // list element read a correctly-loaded empty directory as a hang.)
  // Same tip-clearing discipline as the Covenant leg.
  const rooms = await waitFor(async () => {
    if (await testIdPresent("chat-room-list")) return true;
    const t = await bodyText().catch(() => "");
    if (/No rooms yet/i.test(t)) return true;
    await dismissTips();
    await clickTestId("chat-tab-rooms");
    return null;
  }, 60000, "room list");
  const roomsText = await bodyText().catch(() => "");
  check("rooms-list-loads", !!rooms && !/Opening the channel/i.test(roomsText),
    rooms ? "the room directory renders (lists answer landed)" : "the room list never landed");
  await shot("rooms-list");
} catch (err) {
  console.log(`[cc] DRIVE ABORTED: ${err.message || err}`);
  try { await shot("aborted"); } catch {}
}

const failed = results.filter((r) => !r.ok);
console.log(`\n[cc] ${results.length - failed.length}/${results.length} legs passed · page exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 5)) console.log(`[cc]   exc: ${e}`);
process.exit(failed.length ? 1 : 0);
