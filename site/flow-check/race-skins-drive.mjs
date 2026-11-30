// TARGETED DRIVE — BUGGY RACE SKINS (Nov 6 2026 crew).
// Proves the Draconian race skin LIVE on the draconians world build:
// the parked buggy graded from three bearings on foot, the mounted
// buggy under way (rear elevation), the radial wheel's machine art
// and the fit window's header art — all through the one race→skin
// resolver. Run the SAME script against a pristine base tree for the
// before/after pair (the resolver falls back to the base skin there
// only because the race sets do not exist in that tree — no: the base
// tree has no resolver at all; it draws the base skin, which is the
// honest "before").
//
// Method: token-resume the seeded crew account (doom-buggy crew's
// probe2 method), home ground, third person (KeyC), then walk the
// bearings. Frames land in FLOW_SHOTS; the crew grades them by eye.
//
// Run: cd site && bun flow-check/race-skins-drive.mjs
// Ports are this crew's own (FLOW_PORT 4611 · CDP 9611 · bind .4).
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = process.env.FLOW_SHOTS || new URL("./shots-race-skins/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4611);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-raceskins";
const W = 412, H = 915;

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
  console.log(`[skins] waitFor TIMEOUT: ${label}`);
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
const VK = { KeyW: 87, KeyS: 83, KeyR: 82, KeyF: 70, Space: 32, ArrowLeft: 37, ArrowRight: 39, KeyC: 67 };
const KEYNAME = { Space: " ", KeyW: "w", KeyS: "s", KeyR: "r", KeyF: "f", KeyC: "c", ArrowLeft: "ArrowLeft", ArrowRight: "ArrowRight" };
const keyDown = (code) => page.send("Input.dispatchKeyEvent", { type: "keyDown", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyUp = (code) => page.send("Input.dispatchKeyEvent", { type: "keyUp", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyHold = async (code, ms) => { await keyDown(code); await sleep(ms); await keyUp(code); };
const keyTap = async (code) => { await keyDown(code); await sleep(120); await keyUp(code); };
async function waitReady(ms = 150000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await bodyText().catch(() => "");
    if (t.length > 120 && /Create an account|Found a Colony|Choose Your Legend|FOUNDING|Cradle|Colony|World/i.test(t)) return true;
    await sleep(1500);
  }
  return false;
}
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
const panelText = async () => (await byTestId("vehicle-panel").catch(() => null))?.text ?? "";
const buggyDist = async () => {
  const t = await panelText();
  const m = /buggy[^]*?(\d+)\s*m/i.exec(t) ?? /(\d+)\s*m/.exec(t);
  return m ? Number(m[1]) : null;
};

// First-run layers (the base-tree run's lesson): a save that has
// never seen the prologue plays the whole cinematic over the
// ground, then the Adjutant meet card — the drive walked behind
// both for ten minutes. Skip both by their own controls whenever
// they stand. (Defined with the helpers: step C calls it, and a
// const defined later in the file is a TDZ crash — before2's run.)
const dismissIntroLayers = async () => {
  let acted = false;
  if (await tapTestId("door-prologue-skip")) { await sleep(1200); acted = true; }
  if (await tapTestId("adjutant-meet-skip")) { await sleep(900); acted = true; }
  if (await tapTestId("adjutant-appoint-later-x")) { await sleep(900); acted = true; }
  return acted;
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
  console.log("[skins] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[skins] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[skins] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[skins] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: W, height: H, dpr: 2.625 });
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

// ---------- journey ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);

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

// THE PARK RESET (run 4's lesson): vehicle parks PERSIST in the
// save (vehicleMachines) — earlier runs of this very script drove
// the buggy 26–36 m out and left it there, and the mount button is
// range-gated, so a stale park poisons every later run. Clear the
// persisted machines before entering the ground; the game re-parks
// at the factory spots (the G step's distance read verifies it).
await step("S0", "reset the vehicle parks to factory (save seed)", async () => {
  const savePath = `${SITE_DIR}data/saves/buggycrew406337.json`;
  const raw = JSON.parse(await readFile(savePath, "utf-8"));
  const st = raw.games[raw.activeGameId];
  if (!st) return fail("no active game in the crew save");
  const had = !!st.vehicleMachines;
  delete st.vehicleMachines;
  await writeFile(savePath, JSON.stringify(raw, null, 2));
  await page.send("Page.reload", {});
  await sleep(6000);
  return pass(had ? "persisted park cleared; re-parked at factory" : "already factory");
});

await step("G", "through the door: the home ground stands", async () => {
  const opened = await openHomeGround();
  if (!opened.ok) {
    const t = (await bodyText().catch(() => "")).replace(/\s+/g, " ").slice(0, 220);
    return fail(`home ground page never opened (method: ${opened.method}); surface reads: "${t}"`);
  }
  const gv = await waitFor(() => byTestId("ground-view"), 60000, "ground view");
  if (!gv) return fail("ground view never mounted within 60s");
  if (!(await waitTestId("vehicle-panel", 30000))) return fail("no vehicle panel on the home ground");
  const d = await buggyDist();
  return pass(`opened by ${opened.method}; buggy dist reads ${d ?? "?"} m`);
});

await step("C", "first person (default) and let the skins land", async () => {
  await dismissIntroLayers();
  // FIRST person for the grading frames (runs 2/10's lesson): in
  // third person the buggy at 4–6 m sits in the frame's bottom
  // sliver, behind the Machines panel, the joystick and the hero's
  // own ember troops. In first person the machine fills the
  // center of the frame at every spin bearing.
  await sleep(4000); // the three elevations stream in async
  await sleep(2500);
  await shotHash("00-first-person-spawn");
  return pass("frames graded by eye downstream");
});

// NAVIGATION (the runs' lessons, settled): the panel's distance
// readout is the one honest instrument. From the FACTORY park
// (12 m, open apron — the S0 seed restores it every run) a simple
// distance hill-climb converges in a couple of minutes (run 2:
// 12 → 4 m, whole drive 3.2 min). What does NOT work on this box:
// timed turn sweeps (the dilated clock under-rotates them, run 1),
// the same climb across a built-up colony from a stale 36 m park
// (run 3 — cured by the S0 reset, not by cleverer walking), and a
// compass-probe grid (hundreds of evaluates = quarter-hours, run 5).
const hillClimb = async (target, maxCycles = 42) => {
  let d = await buggyDist();
  let stalls = 0;
  for (let i = 0; i < maxCycles; i++) {
    if (d !== null && d <= target) break;
    const before = d;
    await keyHold("KeyW", 850);
    await sleep(350);
    d = await buggyDist();
    if (before !== null && d !== null && d >= before - 0.4) {
      stalls += 1;
      await keyHold("ArrowLeft", stalls >= 3 ? 9000 : 5200);
      await sleep(300);
      if (stalls >= 3) stalls = 0;
    } else {
      stalls = 0;
    }
  }
  return d;
};
// Vaskar's tutorial cards (run 6's lesson): the Adjutant's
// first-visit card opens over the lower scene and stands there —
// every spin frame wore it. Put the run away before any burst.
const dismissTutorial = async () => {
  // The card is the WALKTHROUGH card (walkthrough-card / walk-exit /
  // walk-next) — runs 6–9 hunted the tutorial-card testid, which is
  // a different component, and swept nothing while it stood there.
  const cardUp = async () => (await testIdPresent("walkthrough-card")) || (await testIdPresent("tutorial-card"));
  if (!(await cardUp())) return false;
  if (await tapTestId("walk-exit")) { await sleep(900); if (!(await cardUp())) return true; }
  // Walk the series out through its own Next/Done buttons.
  for (let i = 0; i < 5; i++) {
    const b = (await byTestId("walk-next").catch(() => null)) ?? (await findBtn(/Next|Done/i).catch(() => null));
    if (!b) break;
    if (b.covered) break;
    await tap(page, b.x, b.y).catch(() => {});
    await sleep(900);
    if (!(await cardUp())) return true;
  }
  if (await tapTestId("tutorial-close")) { await sleep(900); return true; }
  const clicked = await evaluate(page, `(() => {
    const card = document.querySelector('[data-testid="tutorial-card"]');
    if (!card) return false;
    let root = card;
    for (let i = 0; i < 5 && root.parentElement; i++) root = root.parentElement;
    const b = [...root.querySelectorAll('button')].find(x => /^(✕|×|x)$/i.test(x.textContent.trim()) || /close/i.test(x.getAttribute('data-testid') || '') || /close/i.test(x.getAttribute('aria-label') || ''));
    if (b) { b.click(); return true; }
    return false;
  })()`).catch(() => false);
  if (clicked) { await sleep(900); return true; }
  if (await tapTestId("tutorial-fold-close")) { await sleep(900); return true; }
  return false;
};

// One slow full turn in place, shooting densely: at close range the
// buggy crosses the frame at every relative bearing — front, side
// and back elevations all land in the burst, and the crew grades
// the picks by eye.
const spinShots = async (prefix, shots = 20) => {
  await dismissTutorial();
  await keyDown("ArrowLeft");
  for (let i = 0; i < shots; i++) {
    await sleep(2400);
    await shotHash(`${prefix}-${i}`);
    // The Adjutant's card can fire mid-spin (run 8) — sweep it
    // every few frames so it costs at most a short run of frames.
    if (i % 5 === 4) { await dismissIntroLayers(); await dismissTutorial(); }
  }
  await keyUp("ArrowLeft");
  await sleep(600);
};

await step("A", "hill-climb to grading range, spin — every elevation", async () => {
  // 6 m is the framing sweet spot (runs 2/6/7's evidence): at 4 m
  // the machine overflows the phone frame's bottom; at 13+ m it
  // shrinks into the scenery. 6 m also sits inside the 9 m mount
  // gate for the M step that follows.
  const d = await hillClimb(6);
  await dismissIntroLayers();
  await dismissTutorial();
  await shotHash("arrived-0");
  await spinShots("spin");
  const dEnd = await buggyDist();
  return pass(`closed to ${d ?? "?"} m (spin end ${dEnd ?? "?"} m); 20-frame spin burst shot`);
});

// MOUNT + DRIVE: the rear elevation under way (camera trails).
await step("M", "mount and drive straight — rear elevation under way", async () => {
  const d0 = await buggyDist();
  if (d0 === null || d0 > 6) await hillClimb(4);
  let btn = await tapTestId("veh-mount-buggy");
  if (!btn) { await evaluate(page, `document.querySelector('[data-testid="veh-mount-buggy"]')?.click()`).catch(() => {}); btn = true; }
  const mounted = await waitFor(async () => /Step out/i.test(await panelText().catch(() => "")), 20000, "mounted panel");
  if (!mounted) return fail(`mount never took (panel still on foot); dist was ${await buggyDist()} m`);
  await sleep(900);
  await shotHash("mounted-still");
  await sleep(600);
  await keyDown("KeyW");
  for (let i = 0; i < 4; i++) { await sleep(1600); await shotHash(`mounted-${i}`); }
  await keyUp("KeyW");
  await keyHold("KeyS", 1200);
  return pass("mounted (panel verified); drive burst shot");
});

await step("O", "step out at the buggy", async () => {
  const b = await findBtn(/Step out/i);
  if (b) { await tap(page, b.x, b.y); await sleep(2000); return pass("stepped out by button"); }
  await evaluate(page, `[...document.querySelectorAll('button')].find(x => /step out/i.test(x.textContent))?.click()`).catch(() => {});
  await sleep(2000);
  return pass("step-out attempted (dom)");
});

// THE WHEEL + FIT WINDOW: the loadout surfaces show the same skin.
await step("F", "the radial wheel wears the race skin (side art)", async () => {
  const d0 = await buggyDist();
  if (d0 === null || d0 > 8) await hillClimb(6);
  const ok = await tapTestId("veh-fit-open-buggy");
  if (!ok) return fail(`fit-open button not tappable at ${await buggyDist()} m`);
  const wheel = await waitTestId("vehicle-wheel-buggy", 20000);
  if (!wheel) return fail(`the wheel never opened at ${await buggyDist()} m`);
  await sleep(1200);
  await shotHash("wheel");
  const src = await evaluate(page, `document.querySelector('[data-testid="vehicle-wheel-buggy"] img')?.getAttribute('src') ?? ""`);
  return pass(`wheel open; center art src: ${src}`);
});

await step("F2", "the fit window header wears the race skin", async () => {
  const ok = await tapTestId("vehicle-wheel-gun");
  if (!ok) return fail("loadout spoke not tappable");
  const win = await waitTestId("vehicle-fit-buggy", 20000);
  if (!win) return fail("the fit window never opened");
  await sleep(1200);
  // The first-open coach mark ("Drag here… Got it") covers the
  // header art — dismiss it before the grade frame.
  const got = await findBtn(/^Got it$/i).catch(() => null);
  if (got) { await tap(page, got.x, got.y); await sleep(900); }
  await shotHash("fitwindow");
  const src = await evaluate(page, `document.querySelector('[data-testid="vehicle-fit-buggy"] img')?.getAttribute('src') ?? ""`);
  return pass(`fit window open; header art src: ${src}`);
});

console.log("\n===== BUGGY RACE SKINS DRIVE =====");
for (const r of results) console.log(`${r.status.padEnd(6)} ${r.id.padEnd(6)} ${r.name}${r.note ? " — " + r.note : ""}`);
console.log(`exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 6)) console.log(`  EXC ${e}`);
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`RESULT: ${results.length - fails}/${results.length} legs pass · ${fails} fail`);
process.exit(fails ? 1 : 0);
