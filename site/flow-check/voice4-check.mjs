// TARGETED CHECK — COMMS (owner 2026-10-22): the channel, the Hail
// Rule's honest paths, and the exploration question in a world with
// no Escort posted. Driven end to end at phone size (390×844, touch)
// on a fresh profile against a locally served build:
//
//   · the comms button: tap opens the channel (countdown on the
//     button, the opened line on the channel rail), tap again closes
//     it immediately;
//   · "open comms" typed raises the channel; "close comms" closes it;
//   · a hail to a hero NOT on this colony's earned roster ("Gadreel"
//     — a catalog hero this fresh Draconian colony has not earned)
//     fails closed to the battle lane's "not heard": no invented
//     answer, no comms line in his name;
//   · the exploration question ("what level are we on weapons
//     research") is answered on comms honestly: Exploration has no
//     Escort posted, and the answer names the empty post and the desk
//     — and the exchange itself opens the channel.
//
// WHAT THIS PROBE DOES NOT DRIVE, AND WHY: posted-hero answers (the
// hail with a station, the level-3 Q&A with its offer, the tiered
// rush readbacks and the Go executions) need an EARNED hero — the
// Draconian test world's hero wave is unpublished and heroes are
// earned, never seeded. Those paths are pinned by game/comms.test.ts
// (27 tests) against the real roster fixture. Screenshots in shots/.
// Run: cd site && bun flow-check/voice4-check.mjs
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
    try { await screenshot(page, `${SHOTS}/voice4-fail-${id.replace(/\./g, "_")}.png`); } catch {}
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

// ---------- boot (house pattern, copied from voice3-check.mjs) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[vc4] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[vc4] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[vc4] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[vc4] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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

// ---------- shared battle-door helpers (house pattern) ----------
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
const openPracticeBattle = async () => {
  await dismissCard();
  const wp = await findBtn("World", true);
  if (wp) await tap(page, wp.x, wp.y);
  await sleep(5000);
  await dismissCard();
  const first = await findBtn(/Battles|Battle/i) || await findBtn(/Arena/i);
  if (first) { await tap(page, first.x, first.y); await sleep(3500); }
  let watch = await findBtn(/Watch practice battle/i);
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
  if (!watch) return false;
  await tap(page, watch.x, watch.y);
  await sleep(7000);
  return !!(await byTestId("voice-console"));
};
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
const commsButton = () => evaluate(page, `(() => {
  const b = document.querySelector('[data-testid="comms-button"]');
  if (!b) return null;
  const cd = document.querySelector('[data-testid="comms-countdown"]');
  const r = b.getBoundingClientRect();
  return { open: b.getAttribute('data-open'), h: r.height, countdown: cd ? (cd.textContent || '').trim() : null, text: (b.textContent || '').trim() };
})()`);
const commsLines = () => evaluate(page, `(() => [...document.querySelectorAll('[data-testid="comms-line"]')].map(el => ({ text: (el.textContent || '').trim(), speaker: el.getAttribute('data-speaker'), heard: el.getAttribute('data-heard') })))()`);
const exitBattle = async () => {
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
  if (!exit) return false;
  await tap(page, exit.x, exit.y);
  await sleep(3000);
  return !(await evaluate(page, `!!document.querySelector('[data-testid="voice-console"]')`));
};

// ---------- Journey 1 — the channel button: open, countdown, tap-again close ----------
await step("1.1", "practice battle opens; comms button present, closed, at the 44px floor", async () => {
  if (!(await openPracticeBattle())) return fail("practice battle / voice console never opened");
  if (!(await ensureConsoleClear())) return fail("voice console stayed covered");
  const b = await commsButton();
  if (!b) return fail("no [data-testid=comms-button] in the voice console");
  if (b.open !== "no") return fail(`channel should start closed (data-open=${b.open})`);
  if (b.h < 44) return fail(`comms button under the 44px floor (h=${b.h})`);
  return pass(`button closed at ${Math.round(b.h)}px — "${b.text}"`);
});

await step("1.2", "tap opens the channel: countdown on the button + the opened line on the rail", async () => {
  if (!(await tapTestId("comms-button"))) return fail("could not tap the comms button");
  await sleep(1200);
  const b = await commsButton();
  if (!b || b.open !== "yes") return fail(`channel not open after tap (data-open=${b?.open})`);
  if (!b.countdown || !/(10|9|8)s/.test(b.countdown)) return fail(`no honest countdown on the button: "${b.countdown}"`);
  const lines = await commsLines();
  if (!lines.some((l) => /Comms open/.test(l.text))) return fail(`opened line missing from the rail: ${JSON.stringify(lines)}`);
  await screenshot(page, `${SHOTS}/voice4-1-comms-open.png`);
  return pass(`open with countdown "${b.countdown}"; rail: "${lines[lines.length - 1]?.text}"`);
});

await step("1.3", "tap again closes it immediately", async () => {
  if (!(await tapTestId("comms-button"))) return fail("could not tap the comms button again");
  await sleep(600);
  const b = await commsButton();
  if (!b || b.open !== "no") return fail(`channel still open after the second tap (data-open=${b?.open})`);
  if (b.countdown) return fail(`countdown still shown on a closed channel: "${b.countdown}"`);
  return pass("closed on the second tap, countdown gone");
});

// ---------- Journey 2 — the spoken phrases raise and lower the channel ----------
await step("2.1", "'open comms' typed raises the channel", async () => {
  if (!(await typeCommand("open comms"))) return fail("could not type 'open comms'");
  await sleep(1500);
  const b = await commsButton();
  if (!b || b.open !== "yes") return fail(`channel not open after the phrase (data-open=${b?.open})`);
  const lines = await commsLines();
  if (!lines.some((l) => /Comms open/.test(l.text))) return fail("the opened line is not on the rail");
  return pass("the phrase raised the channel");
});

await step("2.2", "'close comms' closes it", async () => {
  if (!(await typeCommand("close comms"))) return fail("could not type 'close comms'");
  await sleep(1500);
  const b = await commsButton();
  if (!b || b.open !== "no") return fail(`channel still open after the phrase (data-open=${b?.open})`);
  const lines = await commsLines();
  if (!lines.some((l) => /Comms closed/.test(l.text))) return fail("the closed line is not on the rail");
  return pass("the phrase closed the channel");
});

// ---------- Journey 3 — the Hail Rule's fail-closed path ----------
await step("3.1", "hail a hero this colony has NOT earned ('Gadreel') → not heard, no invented answer", async () => {
  if (!(await typeCommand("Gadreel"))) return fail("could not type the hail");
  await sleep(2000);
  const r = await latestReceipt();
  if (!r || r.heard !== "no" || !/Not heard/i.test(r.text)) {
    return fail(`expected the battle lane's not-heard receipt, got ${JSON.stringify(r)}`);
  }
  const lines = await commsLines();
  if (lines.some((l) => l.speaker && /Gadreel/i.test(l.speaker))) {
    return fail(`a comms line speaks in Gadreel's name — an answer was invented: ${JSON.stringify(lines)}`);
  }
  return pass(`receipt: "${r.text}" — no hero answered for a name not on the roster`);
});

// ---------- Journey 4 — the exploration question, honestly unstaffed ----------
await step("4.1", "'what level are we on weapons research' → comms names the empty Exploration post", async () => {
  if (!(await typeCommand("what level are we on weapons research"))) return fail("could not type the question");
  await sleep(2000);
  const lines = await commsLines();
  const answer = lines.find((l) => /no Escort posted/i.test(l.text));
  if (!answer) return fail(`no honest empty-post answer on the rail: ${JSON.stringify(lines.map((l) => l.text))}`);
  if (!/Loadout page/i.test(answer.text)) return fail(`the answer does not name the way forward: "${answer.text}"`);
  const b = await commsButton();
  if (!b || b.open !== "yes") return fail("the answered exchange did not open the channel");
  await screenshot(page, `${SHOTS}/voice4-4-exploration-nopost.png`);
  if (!(await exitBattle())) return fail("battle exit failed (Exit Law)");
  return pass(`answer: "${answer.text}" — and the exchange opened the channel; battle exited clean`);
});

console.log(`\n[vc4] exceptions: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 3).join(" | ") : ""}`);
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`[vc4] ${results.length - fails}/${results.length} PASS`);
process.exit(fails ? 1 : 0);
