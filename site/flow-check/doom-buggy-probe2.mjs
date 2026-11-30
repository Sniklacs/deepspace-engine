// TARGETED DRIVE — DOOM BUGGY + SHIPS (owner-ordered Nov 6 2026).
// TEST-ONLY build; never poured by this script. Branch doom-buggy
// over b21011a.
//
// THE JOURNEY, all through the real UI on a fresh account (the road
// in is homeground-drive.mjs's, proven across its drives):
//   0.x sign up → found → settle (leave the guided battle twice,
//       walkthrough, appointment) so the home record exists.
//   S   seam-seed: chaingun pack + Defense Systems 3 + supplies +
//       ONE ready scout ship in the personal shipyard (mid-game
//       goods by seed, the exploration-scroll precedent; every
//       behavior under test is still driven through the real UI).
//   V1  the vehicle panel stands on the home ground; the parked
//       buggy reads its distance; the ship button proves the seed.
//   V2  mount → drive: speed reads live, the frame moves, third
//       person shows the painted buggy carrying the hero.
//   V3  load the chaingun pack onto the rack from the panel.
//   V4  deploy where the buggy stands → the save carries the
//       fielded record on a home plot, chair "ground", pack spent.
//   V5  step out, leave by the door law, re-enter (machines reset
//       to their parks by the door — the session seam, named).
//   V6  take the ship up: climb reads altitude; past the effective
//       ceiling the panel speaks the altitude law in plain words.
//   V7  third person: the ship's painted sprite aloft; LAND commits
//       the telegraphed descent (abort button + countdown stand in
//       for the shadow the screenshot frames); touchdown → parked;
//       step out.
//   V8  the mounted gun: call the first fight from the buggy, hold
//       the trigger (Space) — the Chorus count falls.
//   V9  run-over: drive the patrol down — the count falls again.
//   V10 leave by the door; exceptions tallied.
//
// The judge-level laws (no one-shots, Aegis-first, crush verdicts,
// pilot scaling) are pinned in vehicles.test.ts / ship-flight.test.ts
// / pilot-skills.test.ts — this drive proves the seams LIVE in the
// app: panel → judge → fight → save.
//
// Run: cd site && bun flow-check/doom-buggy-drive.mjs
// Ports are this crew's own (FLOW_PORT 4597 · CDP 9597); only this
// script's own PIDs are killed. Screenshots: flow-check/shots-doom-buggy/.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-doom-buggy/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4597);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-buggy2";
const W = 800, H = 1280;

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(6)} ${id.padEnd(6)} ${name}${note ? " — " + note : ""}`);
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
// COVERED-AWARE probes (adjutant-founding-drive's discipline,
// adopted after runs 1–5 graded DOM presence on stacked pages):
// an element counts only with a real rect, and a tap is refused
// when another element owns the point — elementFromPoint is the
// aim audit, every time.
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  const covered = !(top === el || el.contains(top));
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, covered, text: (el.textContent || '').trim().slice(0, 200) };
})()`);
const hitScrolled = async (id) => {
  await evaluate(page, `(() => { const b = document.querySelector('[data-testid="${id}"]'); if (b) b.scrollIntoView({ block: 'center', inline: 'center' }); })()`).catch(() => {});
  await sleep(450);
  return byTestId(id);
};
const tapTestId = async (id) => { const el = await hitScrolled(id); if (!el || el.covered) return false; await tap(page, el.x, el.y).catch(() => {}); return true; };
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(800);
  }
  console.log(`[buggy] waitFor TIMEOUT: ${label}`);
  return null;
}
const testIdPresent = async (id) => !!(await evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false));
const waitTestId = async (id, ms = 90000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await testIdPresent(id)) return true;
    await sleep(2000);
  }
  return false;
};
const testIdText = async (id) => (await evaluate(page, `document.querySelector('[data-testid="${id}"]')?.textContent ?? ""`).catch(() => "")) ?? "";
const VK = { KeyW: 87, KeyS: 83, KeyR: 82, KeyF: 70, Space: 32, ArrowLeft: 37, ArrowRight: 39 };
const KEYNAME = { Space: " ", KeyW: "w", KeyS: "s", KeyR: "r", KeyF: "f", ArrowLeft: "ArrowLeft", ArrowRight: "ArrowRight" };
const keyDown = (code) => page.send("Input.dispatchKeyEvent", { type: "keyDown", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyUp = (code) => page.send("Input.dispatchKeyEvent", { type: "keyUp", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyHold = async (code, ms) => { await keyDown(code); await sleep(ms); await keyUp(code); };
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
const walkHome = async (maxCycles = 44) => {
  let lastDist = null;
  let stalls = 0;
  for (let i = 0; i < maxCycles; i++) {
    if (!(await testIdPresent("home-ground-page"))) return true;
    const gateText = await evaluate(page, `document.querySelector('[data-testid="ground-door-gate"]')?.textContent ?? ""`).catch(() => "");
    const m = /([0-9]+(?:\.[0-9]+)?)\s*m/.exec(gateText ?? "");
    const dist = m ? Number(m[1]) : null;
    if (dist !== null && lastDist !== null) {
      if (dist >= lastDist - 0.5) stalls += 1; else stalls = 0;
    }
    if (dist !== null) lastDist = dist;
    if (stalls >= 2) { await keyHold("ArrowLeft", 1100); stalls = 0; lastDist = null; continue; }
    await keyHold("KeyW", 900);
    await sleep(350);
  }
  return !(await testIdPresent("home-ground-page"));
};
const openHomeGround = async () => {
  if (await testIdPresent("home-ground-page")) return { ok: true, method: "already-open" };
  const door = (await byTestId("cradle-home-ground-door").catch(() => null)) || (await byTestId("cradle-home-ground-door-fallback").catch(() => null));
  if (!door) return { ok: false, method: "no-door" };
  if (!door.covered) await tap(page, door.x, door.y).catch(() => {});
  if (await waitTestId("home-ground-page", 25000)) return { ok: true, method: "tap" };
  await evaluate(page, `document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]')?.click()`).catch(() => {});
  if (await waitTestId("home-ground-page", 60000)) return { ok: true, method: "dom-click (tap did not take)" };
  return { ok: false, method: "neither" };
};
const shotHash = async (name) => {
  const path = `${SHOTS}/${name}.png`;
  await screenshot(page, path);
  const buf = await readFile(path);
  return createHash("sha256").update(buf).digest("hex").slice(0, 16);
};

const coverInfo = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return top ? (top.getAttribute && (top.getAttribute('data-testid') || top.className || top.tagName)) : null;
})()`).catch(() => null);
const tapSmart = async (id) => {
  const el = await hitScrolled(id);
  if (!el) return false;
  if (!el.covered) { await tap(page, el.x, el.y).catch(() => {}); return true; }
  const pts = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="${id}"]');
    if (!el) return [];
    const r = el.getBoundingClientRect();
    const out = [];
    for (const fx of [0.15, 0.3, 0.7, 0.85]) for (const fy of [0.3, 0.7]) {
      const x = r.x + r.width * fx, y = r.y + r.height * fy;
      const top = document.elementFromPoint(x, y);
      if (top === el || el.contains(top)) out.push({ x, y });
    }
    return out;
  })()`).catch(() => []);
  if (pts && pts.length) { await tap(page, pts[0].x, pts[0].y).catch(() => {}); return true; }
  return false;
};

const walkHomeFacingAway = async () => {
  let closed = !(await testIdPresent("home-ground-page"));
  if (closed) return true;
  await keyHold("KeyS", 2600);
  for (let i = 0; i < 8 && !closed; i++) {
    closed = !(await testIdPresent("home-ground-page"));
    if (!closed) { await keyHold("KeyS", 800); await sleep(300); }
  }
  if (!closed) closed = await walkHome();
  return closed;
};
const chorusStanding = async () => {
  const t = await testIdText("ground-fight-hud");
  const m = /standing:\s*(\d+)/.exec(t);
  return m ? Number(m[1]) : null;
};

// ---------- boot (house pattern; this crew's ports only) ----------
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({
  password_manager: { enabled: false },
  profile: { password_manager_leak_detection: false },
  credentials_enable_service: false,
  autofill: { enabled: false },
}));
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[buggy] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[buggy] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => {
      const s = connect(443, process.env.FLOW_BIND_IP || "127.0.0.1");
      s.once("connect", () => { s.destroy(); resolve(true); });
      s.once("error", () => resolve(false));
    });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[buggy] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[buggy] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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

// ---------- save seam ----------
const ACCOUNT = "BuggyCrew" + String(Date.now()).slice(-6);
const ACCOUNT_ID = ACCOUNT.toLowerCase();
const savePath = `${SITE_DIR}data/saves/${ACCOUNT_ID}.json`;
const readSave = async () => JSON.parse(await readFile(savePath, "utf-8"));
const activeState = (saves) => saves.games[saves.activeGameId];
const seedSave = async (mutate) => {
  const saves = await readSave();
  const st = activeState(saves);
  if (!st) throw new Error("no active game in the save to seed");
  mutate(st);
  await writeFile(savePath, JSON.stringify(saves, null, 2));
  await page.send("Page.reload", {});
  await sleep(6000);
};

// ---------- Journey 0 — the standard test player's road in ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
// ---------- probe2 steps: log in as a seeded crew account ----------
await step("L1", "resume buggycrew406337 via its stored session token", async () => {
  if (!firstReady) return fail("page never rendered a known surface within 180s");
  await evaluate(page, `localStorage.setItem("deepspace_session_token", "9e941f37d3de3ac928562ef2325cb70fb09c5979b863aded5e3987e135bb4c7e")`);
  await page.send("Page.reload", {});
  await sleep(6000);
  const shell = await waitFor(async () => {
    const tt = await bodyText().catch(() => "");
    return !/Create an account/i.test(tt) && /World|Colony|Cradle|War Room/i.test(tt);
  }, 240000, "game shell after token resume");
  if (!shell) {
    const tt = (await bodyText().catch(() => "")).replace(/\s+/g, " ").slice(0, 220);
    return fail(`game shell never stood after token resume; surface reads: "${tt}"`);
  }
  return pass("shell stands");
});

await step("L2", "dismiss any intro/walkthrough overlays", async () => {
  let t0 = await bodyText().catch(() => "");
  if (/Choose your language/i.test(t0)) {
    const en = await findBtn(/English/i);
    if (en) { await tap(page, en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(3000); }
  }
  for (let i = 0; i < 6; i++) {
    const t = await bodyText().catch(() => "");
    if (/SKIP INTRO/i.test(t)) { const b = await findBtn(/Skip Intro/i); if (b) { await tap(page, b.x, b.y); await sleep(2500); continue; } }
    const b = await findBtn(/^(Close|Got it|Skip|Continue|Appoint|Accept)$/i).catch(() => null);
    if (b) { await tap(page, b.x, b.y); await sleep(1500); continue; }
    break;
  }
  return pass("overlays swept");
});

await step("G", "through the door: the home ground stands", async () => {
  const opened = await openHomeGround();
  if (!opened.ok) {
    const t = (await bodyText().catch(() => "")).replace(/\s+/g, " ").slice(0, 220);
    return fail(`home ground page never opened (method: ${opened.method}); surface reads: "${t}"`);
  }
  const gv = await waitFor(() => byTestId("ground-view"), 60000, "ground view");
  if (!gv) return fail("ground view never mounted within 60s");
  return pass(`opened by ${opened.method}`);
});

const probeTail = async (n = 3) => evaluate(page, `JSON.stringify((window.__vehDraw ?? []).filter(e => e.gate === "buggy").slice(-${n}))`).catch((e) => "eval failed: " + e.message);
const drawnTail = async (n = 2) => evaluate(page, `JSON.stringify((window.__vehDraw ?? []).filter(e => e.gate === "drawn").slice(-${n}))`).catch((e) => "eval failed: " + e.message);

await step("P1", "third person via KeyC; face the parked buggy; read the draw", async () => {
  if (!(await waitTestId("vehicle-panel", 30000))) return fail("no vehicle panel on the home ground");
  await sleep(2000);
  const readMode = async () => {
    for (let i = 0; i < 3; i++) {
      const tail = await probeTail(1).catch(() => "");
      const m = /"camMode":"(\w+)"/.exec(tail)?.[1];
      if (m) return m;
      await sleep(1500);
    }
    return "none";
  };
  let mode = await readMode();
  if (mode === "first") {
    await page.send("Input.dispatchKeyEvent", { type: "keyDown", code: "KeyC", key: "c" }).catch(() => {});
    await page.send("Input.dispatchKeyEvent", { type: "keyUp", code: "KeyC", key: "c" }).catch(() => {});
    await sleep(2500);
    mode = await readMode();
  }
  if (mode !== "third") return fail(`camMode=${mode} after KeyC — cannot anchor`);
  // Face the parked buggy: it parks at spawn+(6,+6); spawn yaw is pi
  // (facing -z); the buggy sits behind-right. Turn left toward yaw
  // ~1.05. Under load the dilated clock crawls (measured ~0.07 rad per
  // wall second in run h) -> hold long, shooting as we sweep.
  await keyDown("ArrowLeft");
  for (let i = 0; i < 5; i++) { await sleep(8000); await shotHash(`probe-facing-${i}`); }
  await keyUp("ArrowLeft");
  await sleep(1200);
  const drawn = await drawnTail(3);
  const ok = /"ret":\{"scx":/.test(drawn);
  return ok
    ? pass(`THIRD person; buggy DRAWN (ret non-null): ${String(drawn).slice(0, 700)}`)
    : fail(`third person but drawn ret still null: ${String(drawn).slice(0, 700)}`);
});

await step("P2", "mount + drive a slow circle, anchor frames", async () => {
  let btn = await tapTestId("veh-mount-buggy");
  if (!btn) { await evaluate(page, `document.querySelector('[data-testid="veh-mount-buggy"]')?.click()`).catch(() => {}); btn = true; }
  await sleep(2500);
  const tail = await probeTail(2);
  const vehMode = /"vehMode":"(\w+)"/.exec(tail)?.[1] ?? "none";
  if (vehMode !== "buggy") return fail(`mount tap landed but vehMode=${vehMode}. tail: ${String(tail).slice(0, 500)}`);
  // Drive OUT first (straight, ~9s) so the boom clears the spawn
  // buildings and reaches full length, then a slow circle for frames.
  await keyDown("KeyW");
  await sleep(9000);
  await keyDown("ArrowLeft");
  for (let i = 0; i < 5; i++) { await sleep(2200); await shotHash(`probe-anchor-${i}`); }
  await keyUp("KeyW");
  await keyUp("ArrowLeft");
  const drawn = await drawnTail(2);
  return pass(`mounted; drawn tail: ${String(drawn).slice(0, 700)}`);
});
console.log("\n===== DOOM BUGGY + SHIPS DRIVE =====");
for (const r of results) console.log(`${r.status.padEnd(6)} ${r.id.padEnd(6)} ${r.name}${r.note ? " — " + r.note : ""}`);
console.log(`exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 6)) console.log(`  EXC ${e}`);
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`RESULT: ${results.length - fails}/${results.length} legs pass · ${fails} fail`);
process.exit(fails ? 1 : 0);
