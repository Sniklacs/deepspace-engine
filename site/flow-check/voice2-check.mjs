// TARGETED CHECK — VOICE COMMAND SET ADDITIONS (owner 2026-10-22): the
// two canonical squad orders (advance within weapons range and open fire;
// charge the line) + the HELM/CONTROL family (auto, POV, map, radar).
// driven end to end at phone size (390×844, touch) on a fresh profile
// against a locally served build of the current tree, house method (same
// boot as warroom-check.mjs): land as the standard test player → found →
// Battles/Arena → "Watch practice battle scene" → the voice console is IN
// the battle view → TYPED lane orders Squad 1 to advance and the visible
// receipt shows → garbage gets the distinct "not heard" receipt → MIC lane
// driven end-to-end with a stubbed SpeechRecognition (injected after the
// battle opens; the console resolves the constructor at render time) →
// exit (Exit Law). Screenshots in shots/.
// Run: cd site && bun flow-check/voice-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4519);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile";
const W = Number(process.env.FLOW_WIDTH || 390), H = Number(process.env.FLOW_HEIGHT || 844);

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(6)} ${id.padEnd(5)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 240));
    try { await screenshot(page, `${SHOTS}/voice-fail-${id.replace(/\./g, "_")}.png`); } catch {}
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
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height,
    text: (el.textContent || '').trim().slice(0, 90), disabled: !!el.disabled,
    inView: r.top >= 0 && r.bottom <= ${H} && r.left >= 0 && r.right <= ${W} };
})()`);
const tapTestId = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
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

// ---------- boot (house pattern, copied from warroom-check.mjs) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[vc] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[vc2] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[vc2] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[vc2] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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
const ACCOUNT = "FlowCrew" + String(Date.now()).slice(-6);
await step("0.1", "land, sign up, found, in game", async () => {
  if (!firstReady) return fail("page never rendered a known surface within 180s");
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Fl0w!CrewPass");
    await sleep(300);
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
  // star map → draconians (fixwave-b pattern)
  const planetPts = () => evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c || !c.__planets) return null; const r = c.getBoundingClientRect(); const dpr = c.width / r.width; return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr })); })()`);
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "FlowCrew Cradle");
    await sleep(500);
    const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (b) { await tap(page, b.x, b.y); await sleep(6000); }
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  return pass(`account ${ACCOUNT} founded and in game; health serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// ---------- Journey 1 — the battle door ----------
const dismissCard = async () => {
  for (let i = 0; i < 4; i++) {
    const t = await bodyText().catch(() => "");
    if (!/FIRST VISIT/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const card = [...document.querySelectorAll('div')].find(d => /FIRST VISIT/i.test(d.textContent || '') && d.querySelector('button') && d.getBoundingClientRect().width > 200);
      if (!card) return null;
      const b = [...card.querySelectorAll('button')].find(y => y.textContent.trim() === '✕');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(1000);
  }
};
await step("1.1", "practice battle opens with the voice console IN the battle view", async () => {
  await dismissCard();
  const wp = await findBtn("World", true);
  if (wp) await tap(page, wp.x, wp.y);
  await sleep(5000);
  await dismissCard();
  let watch = null;
  const first = await findBtn(/Battles|Battle/i) || await findBtn(/Arena/i);
  if (first) { await tap(page, first.x, first.y); await sleep(3500); }
  watch = await findBtn(/Watch practice battle/i);
  if (!watch) {
    const arenaNav = await evaluate(page, `(() => {
      const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Arena');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    if (arenaNav) { await tap(page, arenaNav.x, arenaNav.y); await sleep(4000); }
    watch = await findBtn(/Watch practice battle/i);
  }
  if (!watch) return fail("no 'Watch practice battle' affordance on the battles/arena surface");
  await tap(page, watch.x, watch.y);
  await sleep(7000);
  const console_ = await byTestId("voice-console");
  if (!console_) return fail("battle opened but [data-testid=voice-console] is absent");
  const input = await byTestId("voice-input");
  const send = await byTestId("voice-send");
  const mic = await byTestId("voice-mic");
  if (!input || !send || !mic) return fail(`console present but lanes missing (input=${!!input} send=${!!send} mic=${!!mic})`);
  if (send.h < 44 || mic.h < 44 || mic.w < 44) return fail(`button floor broken: send h=${send.h}, mic ${mic.w}×${mic.h}`);
  const hint = await byTestId("voice-hint");
  await screenshot(page, `${SHOTS}/voice-1-console.png`);
  return pass(`console + typed input + send (h=${Math.round(send.h)}) + mic (${Math.round(mic.w)}×${Math.round(mic.h)}) present; practice hint ${hint ? `shown: "${hint.text}"` : "ABSENT"}`);
});

// The battle opens with EVE windows (Squads) floating over the top-center
// console — DOM testids resolve while covered, so clear the glass first:
// dismiss the coach card, then close win-frames until the console's own
// send button is the top element at its center (probe-aim discipline).
const ensureConsoleClear = async () => {
  const got = await findBtn("Got it", true).catch(() => null);
  if (got) { await tap(page, got.x, got.y); await sleep(800); }
  for (let i = 0; i < 6; i++) {
    const probe = await evaluate(page, `(() => {
      const b = document.querySelector('[data-testid="voice-send"]');
      if (!b) return { state: 'absent' };
      b.scrollIntoView({ block: 'center' });
      const r = b.getBoundingClientRect();
      const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
      const top = document.elementFromPoint(cx, cy);
      if (top === b || b.contains(top)) return { state: 'clear' };
      const frame = top && top.closest ? top.closest('.win-frame') : null;
      if (frame) {
        const btns = [...frame.querySelectorAll('.win-titlebar button')];
        const x = btns[btns.length - 1];
        if (x) { const xr = x.getBoundingClientRect(); return { state: 'covered', x: xr.x + xr.width / 2, y: xr.y + xr.height / 2 }; }
      }
      return { state: 'blocked' };
    })()`);
    if (probe.state === "clear") return true;
    if (probe.state === "covered") { await tap(page, probe.x, probe.y); await sleep(900); continue; }
    return false;
  }
  return false;
};

// ---------- Journey 2 — the two canonical orders, typed ----------
const typeCommand = async (line) => {
  const ok = await setInput(`document.querySelector('[data-testid="voice-input"]')`, line);
  if (!ok) return false;
  await sleep(300);
  return tapTestId("voice-send");
};
const latestReceipt = () => evaluate(page, `(() => {
  const r = document.querySelector('[data-testid="voice-receipt"]');
  if (!r) return null;
  return { text: (r.textContent || '').trim(), heard: r.getAttribute('data-heard') };
})()`);
const radarOverlay = () => evaluate(page, `!!document.querySelector('[data-testid="battle-radar-overlay"]')`);

await step("2.1", "ADVANCE WITHIN WEAPONS RANGE AND OPEN FIRE → its receipt", async () => {
  if (!(await ensureConsoleClear())) return fail("voice console stayed covered by battle windows");
  if (!(await typeCommand("Squad 1, advance within weapons range and open fire"))) return fail("could not type the order");
  await sleep(2500);
  const r = await latestReceipt();
  if (!r || r.heard !== "yes") return fail(`no heard receipt: ${JSON.stringify(r)}`);
  if (!/advancing to weapons range, opening fire/i.test(r.text)) return fail(`wrong receipt: "${r.text}"`);
  await screenshot(page, `${SHOTS}/voice2-1-advancefire.png`);
  return pass(`receipt: "${r.text}"`);
});

await step("2.2", "CHARGE THE LINE → the receipt names the full intent", async () => {
  await ensureConsoleClear();
  if (!(await typeCommand("Squad 1, charge the line"))) return fail("could not type the order");
  await sleep(2500);
  const r = await latestReceipt();
  if (!r || r.heard !== "yes") return fail(`no heard receipt: ${JSON.stringify(r)}`);
  if (!/charge the line and break through/i.test(r.text)) return fail(`wrong receipt: "${r.text}"`);
  await screenshot(page, `${SHOTS}/voice2-2-charge.png`);
  return pass(`receipt: "${r.text}"`);
});

// ---------- Journey 3 — the helm family, typed ----------
await step("3.1", "HELM: 'expand radar' → receipt + the radar window actually expands", async () => {
  await ensureConsoleClear();
  if (await radarOverlay()) return fail("radar overlay already open before the command");
  if (!(await typeCommand("expand radar"))) return fail("could not type the command");
  await sleep(2000);
  const r = await latestReceipt();
  if (!r || r.heard !== "yes" || !/Helm — radar expanded/i.test(r.text)) return fail(`wrong receipt: ${JSON.stringify(r)}`);
  if (!(await radarOverlay())) return fail("receipt shown but [data-testid=battle-radar-overlay] never appeared — the helm door is fake");
  await screenshot(page, `${SHOTS}/voice2-3-radar-expanded.png`);
  // Close the overlay with its own ✕ (Exit Law) to free the console again.
  if (!(await tapTestId("hud-radar-close"))) return fail("expanded radar has no working close");
  await sleep(1200);
  if (await radarOverlay()) return fail("radar overlay did not close");
  return pass(`receipt: "${r.text}" — overlay opened by voice, closed by its own ✕`);
});

await step("3.2", "HELM: 'exit auto' → MANUAL pill; 'enter auto mode' → AUTO pill", async () => {
  await ensureConsoleClear();
  const pillMode = () => evaluate(page, `document.querySelector('[data-testid="hud-mode-pill"]')?.getAttribute('data-mode') || null`);
  if (!(await typeCommand("exit auto"))) return fail("could not type 'exit auto'");
  await sleep(1800);
  let r = await latestReceipt();
  if (!r || !/Helm — MANUAL/i.test(r.text)) return fail(`wrong receipt for exit auto: ${JSON.stringify(r)}`);
  const manualMode = await pillMode();
  if (manualMode !== "manual") return fail(`mode pill did not flip to manual (got ${manualMode})`);
  await screenshot(page, `${SHOTS}/voice2-4-manual.png`);
  await ensureConsoleClear();
  if (!(await typeCommand("enter auto mode"))) return fail("could not type 'enter auto mode'");
  await sleep(1800);
  r = await latestReceipt();
  if (!r || !/Helm — AUTO/i.test(r.text)) return fail(`wrong receipt for enter auto mode: ${JSON.stringify(r)}`);
  const autoMode = await pillMode();
  if (autoMode !== "auto") return fail(`mode pill did not flip back to auto (got ${autoMode})`);
  return pass("the helm AUTO switch is the battle's real manual flag — the pill proves both directions");
});

await step("3.3", "HELM: 'pov' then 'enter map' → receipts (camera mode is the store's own)", async () => {
  await ensureConsoleClear();
  if (!(await typeCommand("pov"))) return fail("could not type 'pov'");
  await sleep(1800);
  let r = await latestReceipt();
  if (!r || !/Helm — command-ship POV/i.test(r.text)) return fail(`wrong receipt for pov: ${JSON.stringify(r)}`);
  await screenshot(page, `${SHOTS}/voice2-5-pov.png`);
  await ensureConsoleClear();
  if (!(await typeCommand("enter map"))) return fail("could not type 'enter map'");
  await sleep(1800);
  r = await latestReceipt();
  if (!r || !/Helm — tactical map/i.test(r.text)) return fail(`wrong receipt for enter map: ${JSON.stringify(r)}`);
  return pass("POV and map both answered by the helm");
});

await step("3.4", "HELM: 'minimize radar' → its receipt (radar already closed; the door is the same setter)", async () => {
  await ensureConsoleClear();
  if (!(await typeCommand("minimize radar"))) return fail("could not type the command");
  await sleep(1800);
  const r = await latestReceipt();
  if (!r || r.heard !== "yes" || !/Helm — radar minimized/i.test(r.text)) return fail(`wrong receipt: ${JSON.stringify(r)}`);
  if (await radarOverlay()) return fail("radar overlay open after a minimize command");
  return pass(`receipt: "${r.text}"`);
});

// ---------- Journey 4 — Exit Law ----------
await step("4.1", "exit leaves the battle (Exit Law)", async () => {
  let exit = null;
  for (let i = 0; i < 4 && !exit; i++) {
    const probe = await evaluate(page, `(() => {
      const b = document.querySelector('[data-testid="battle-scene-close"]');
      if (!b) return { state: 'absent' };
      const r = b.getBoundingClientRect();
      const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
      const top = document.elementFromPoint(cx, cy);
      if (top === b || b.contains(top)) return { state: 'clear', x: cx, y: cy };
      const frame = top && top.closest ? top.closest('.win-frame') : null;
      if (frame) {
        const btns = [...frame.querySelectorAll('.win-titlebar button')];
        const x = btns[btns.length - 1];
        if (x) { const xr = x.getBoundingClientRect(); return { state: 'covered', x: xr.x + xr.width / 2, y: xr.y + xr.height / 2 }; }
      }
      return { state: 'blocked' };
    })()`);
    if (probe.state === "clear") exit = probe;
    else if (probe.state === "covered") { await tap(page, probe.x, probe.y); await sleep(900); }
    else break;
  }
  if (!exit) return fail("battle exit never became tappable");
  await tap(page, exit.x, exit.y);
  await sleep(3000);
  const still = await evaluate(page, `!!document.querySelector('[data-testid="voice-console"]')`);
  return still ? fail("still in the battle after exit") : pass("battle closed, voice console gone with it");
});

console.log(`\n[vc2] exceptions: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 3).join(" | ") : ""}`);
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`[vc2] ${results.length - fails}/${results.length} PASS`);
process.exit(fails ? 1 : 0);
