// TARGETED CHECK — COMPLETION NOTIFICATIONS (owner Oct 24 2026: "we need
// freaking notifications — BAD. We need ding ding ding ding ding"), driven
// end to end at phone size (390×844, touch) on a fresh profile against a
// locally served build of THIS tree:
//
//   · BURST COLLAPSE — an expedition return + a study completion rewound so
//     they resolve in the SAME server advance: the client diff carries both
//     events, the reports bell flags both, and exactly ONE arrival ding
//     sounds (an AudioContext spy counts the ding's two notes: E6 1318.5 Hz
//     + A6 1760 Hz — one pair, not two).
//   · THE FLAG PERSISTS + CLEARS BY THE PLAYER'S TAP — the bell badge waits
//     until the Reports sheet is opened; the sheet lists both landings and
//     the badge is gone afterwards.
//   · A SECOND FAMILY ALONE — a muster order landing by itself earns its own
//     single ding and its own report line.
//   · MUTE — with the device mute persisted on, a third completion (chipset
//     study) still raises the bell flag but schedules ZERO ding tones:
//     sound and sight each complete alone.
//
// Completions are forced the honest way: real records are seeded into the
// server's save with future timers (the client loads and HOLDS them as
// in-flight prev state), then their start stamps are rewound in the save so
// the engine's own lazy resolver lands them on the next 4 s poll.
//
// Screenshots in shots/. Run: cd site && bun flow-check/dings-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4531);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-dings";
const W = 390, H = 844;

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
    try { await screenshot(page, `${SHOTS}/dings-fail-${id.replace(/\./g, "_")}.png`); } catch {}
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
const dismissDebrief = async () => {
  for (let i = 0; i < 4; i++) {
    const t = await bodyText().catch(() => "");
    if (!/THE DAILY DEBRIEF/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const head = [...document.querySelectorAll('div, h1, h2, h3')].find(d => /THE DAILY DEBRIEF/i.test(d.textContent || '') && d.getBoundingClientRect().width > 200);
      let box = head;
      while (box && ![...box.querySelectorAll('button')].some(y => y.textContent.trim() === '✕')) box = box.parentElement;
      if (!box) return null;
      const b = [...box.querySelectorAll('button')].find(y => y.textContent.trim() === '✕');
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(1200);
  }
};
// The bell's unread count. The badge bubble renders as a <bdi> element (NOT
// span/div — a span/div-only query read 0 forever in the first run of this
// drive: a probe defect, convicted by probe2 + the Ribbon source). Read the
// aria-label first ("N new reports"), fall back to any numeric bubble node.
const bellCount = () => evaluate(page, `(() => {
  const b = document.querySelector('[data-testid="ribbon-reports"]');
  if (!b) return -1;
  const m = /([0-9]+)\\s+new/.exec(b.getAttribute('aria-label') || '');
  if (m) return Number(m[1]);
  const bubble = [...b.querySelectorAll('span, div, bdi')].map(x => x.textContent.trim()).find(x => /^\\d+$/.test(x));
  return bubble ? Number(bubble) : 0;
})()`);
// Tap the reports bell. The ribbon's tabstrip SCROLLS horizontally — the
// bell can sit off-viewport, and a raw-rect tap then lands on the scene
// (panning it) instead of the bell (convicted by the fail screenshot).
const tapBell = async () => {
  const pt = await evaluate(page, `(() => {
    const b = document.querySelector('[data-testid="ribbon-reports"]');
    if (!b) return null;
    b.scrollIntoView({ block: 'nearest', inline: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (!pt) return false;
  await tap(page, pt.x, pt.y);
  return true;
};
// Ding tones observed by the AudioContext spy (E6 + A6 are the ding pair).
const dingTones = () => evaluate(page, `(window.__tones || []).filter(t => t.freq === 1318.5 || t.freq === 1760).length`);
const dingPairs = () => evaluate(page, `(window.__tones || []).filter(t => t.freq === 1760).length`);

// ---------- boot (house pattern) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
{
  const { connect } = await import("node:net");
  const held = () => new Promise((resolve) => {
    const s = connect(443, "127.0.0.1");
    s.once("connect", () => { s.destroy(); resolve(true); });
    s.once("error", () => resolve(false));
  });
  const t0 = Date.now();
  while ((await held()) && Date.now() - t0 < 15 * 60 * 1000) {
    console.log("[dg] port 443 is held by another probe run — waiting for it to free…");
    await sleep(20000);
  }
  if (await held()) { console.error("[dg] port 443 never freed"); process.exit(2); }
}
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[dg] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[dg] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[dg] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[dg] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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
// The sound spy: record every oscillator start (freq + type) from birth, so
// the ding is proven from the sound layer's own output, not from pixels.
await page.send("Page.enable").catch(() => {});
await page.send("Page.addScriptToEvaluateOnNewDocument", {
  source: `(() => {
    window.__tones = [];
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC || AC.__dingsSpy) return;
    AC.__dingsSpy = true;
    const orig = AC.prototype.createOscillator;
    AC.prototype.createOscillator = function () {
      const osc = orig.call(this);
      const origStart = osc.start.bind(osc);
      osc.start = (when) => { try { window.__tones.push({ freq: osc.frequency.value, type: osc.type, at: Date.now() }); } catch {} return origStart(when); };
      return osc;
    };
  })();`,
});

const ACCOUNT = "DingsCrew" + String(Date.now()).slice(-6);
const ACCOUNT_ID = ACCOUNT.toLowerCase();
const GOOD_PW = "Dings!Pass2026x";
const savePath = `${SITE_DIR}data/saves/${ACCOUNT_ID}.json`;
const readJson = async (p) => JSON.parse(await readFile(p, "utf-8"));
const writeSave = async (saves) => writeFile(savePath, JSON.stringify(saves, null, 2));

// ---------- Journey 0 — sign up, found, get in ---------------------------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
await step("0.1", "compliant password signs up; colony founded; in game", async () => {
  if (!firstReady) return fail("page never rendered a known surface within 180s");
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
  }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, GOOD_PW);
  await sleep(400);
  const b = await findBtn(/Create Account/i);
  if (!b) return fail("no Create Account button");
  await tap(page, b.x, b.y);
  await sleep(5000);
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Dings Cradle");
    await sleep(500);
    const fb = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (fb) { await tap(page, fb.x, fb.y); await sleep(6000); }
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  await dismissDebrief();
  await dismissCard();
  return pass(`account ${ACCOUNT} founded and in game; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// ---------- Journey 1 — the burst: two completions, ONE ding -------------
await step("1.0", "seed: an expedition out + a study running (future timers)", async () => {
  const saves = await readJson(savePath);
  const st = saves.games[saves.activeGameId];
  if (!st) return fail("no active game in the save to seed");
  const now = Date.now();
  st.expeditions = [
    { id: "exp-dings-1", zoneId: "watchtower-row", label: "Watchtower Row", assignedScientists: 1, suppliesCost: 100, startedAt: now, durationMs: 600_000, status: "out", lossPct: 0, protection: 1, pureAtLaunch: false },
  ];
  st.studies = [{ id: "study-dings-1", kind: "ember", startedAt: now, durationMs: 600_000, status: "studying" }];
  await writeSave(saves);
  await page.send("Page.reload", {});
  await sleep(7000);
  await dismissDebrief();
  await dismissCard();
  const bell = await bellCount();
  if (bell !== 0) return fail(`bell should start silent, read ${bell}`);
  return pass("client holds both as in-flight; bell at 0");
});

await step("1.1", "rewind both → both land in one advance → bell 2, exactly ONE ding", async () => {
  const tonesBefore = await dingTones();
  let bell = 0;
  for (let attempt = 0; attempt < 3 && bell < 2; attempt++) {
    const saves = await readJson(savePath);
    const st = saves.games[saves.activeGameId];
    const exp = (st.expeditions || []).find((e) => e.id === "exp-dings-1");
    if (exp) exp.startedAt = Date.now() - 660_000;
    const study = (st.studies || []).find((s) => s.id === "study-dings-1");
    if (study) study.startedAt = Date.now() - 660_000;
    await writeSave(saves);
    const t0 = Date.now();
    while (Date.now() - t0 < 20000) {
      bell = await bellCount();
      if (bell >= 2) break;
      await sleep(1500);
    }
  }
  if (bell < 2) {
    await screenshot(page, `${SHOTS}/dings-fail-burst.png`);
    return fail(`bell never reached 2 (read ${bell}) — the burst did not land as flags`);
  }
  const tones = await dingTones();
  const pairs = await dingPairs();
  await screenshot(page, `${SHOTS}/dings-1-burst-bell.png`);
  if (tones - tonesBefore !== 2 || pairs !== 1) {
    return fail(`expected exactly ONE ding (2 notes, 1 pair) for the burst; saw ${tones - tonesBefore} ding tones / ${pairs} pairs`);
  }
  return pass("two completions flagged; one ding pair sounded for the whole burst");
});

await step("1.2", "open Reports: both lines listed; the tap clears the flag", async () => {
  if (!(await tapBell())) return fail("no reports bell");
  await sleep(1500);
  const t = await bodyText();
  if (!/returned/i.test(t) || !/finished studying/i.test(t)) {
    await screenshot(page, `${SHOTS}/dings-fail-reports.png`);
    const dlg = await evaluate(page, `(() => { const d = document.querySelector('[role="dialog"]'); return d ? d.innerText.slice(0, 500) : 'NO DIALOG'; })()`);
    return fail(`reports sheet does not list both landings; dialog: ${dlg}`);
  }
  await screenshot(page, `${SHOTS}/dings-2-reports-open.png`);
  const bell = await bellCount();
  if (bell !== 0) return fail(`badge should clear on the visit; still reads ${bell}`);
  // close the sheet by its own ✕
  const x = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(y => y.textContent.trim() === '✕' && y.offsetParent); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (x) { await tap(page, x.x, x.y); await sleep(800); }
  return pass("both landings listed; badge cleared by the player's own tap");
});

// ---------- Journey 2 — a second family alone: the muster ----------------
await step("2.1", "muster lands alone → its own ding + report line", async () => {
  const saves = await readJson(savePath);
  const st = saves.games[saves.activeGameId];
  if (!st.troops?.home) return fail("save has no troops record to seed a muster into");
  st.troops.home.musterQueue = [
    { id: "m-dings-1", type: "warden", tier: 1, count: 4, startedAt: Date.now(), completesAt: Date.now() + 600_000 },
  ];
  await writeSave(saves);
  await page.send("Page.reload", {});
  await sleep(7000);
  await dismissDebrief();
  await dismissCard();
  const pairsBefore = await dingPairs();
  let bell = 0;
  for (let attempt = 0; attempt < 3 && bell < 1; attempt++) {
    const s2 = await readJson(savePath);
    const st2 = s2.games[s2.activeGameId];
    const order = (st2.troops?.home?.musterQueue || []).find((o) => o.id === "m-dings-1");
    if (order) order.completesAt = Date.now() - 1000;
    await writeSave(s2);
    const t0 = Date.now();
    while (Date.now() - t0 < 20000) {
      bell = await bellCount();
      if (bell >= 1) break;
      await sleep(1500);
    }
  }
  if (bell < 1) return fail("muster landing never flagged the bell");
  const pairs = await dingPairs();
  if (pairs - pairsBefore !== 1) return fail(`expected exactly one more ding; pairs went ${pairsBefore} → ${pairs}`);
  if (!(await tapBell())) return fail("no reports bell");
  await sleep(1500);
  const t = await bodyText();
  if (!/Muster complete/i.test(t)) return fail(`muster report line missing; saw: ${t.slice(0, 400)}`);
  await screenshot(page, `${SHOTS}/dings-3-muster-report.png`);
  const x = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(y => y.textContent.trim() === '✕' && y.offsetParent); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (x) { await tap(page, x.x, x.y); await sleep(800); }
  return pass("muster landed with its own ding and its own line");
});

// ---------- Journey 3 — muted: the flag without the sound -----------------
await step("3.1", "muted: a study lands — bell flags, ZERO ding tones", async () => {
  const saves = await readJson(savePath);
  const st = saves.games[saves.activeGameId];
  st.studies = [{ id: "study-dings-2", kind: "chipset", startedAt: Date.now(), durationMs: 600_000, status: "studying" }];
  await writeSave(saves);
  await evaluate(page, `localStorage.setItem('unbound.muted.v1', '1')`);
  await page.send("Page.reload", {});
  await sleep(7000);
  await dismissDebrief();
  await dismissCard();
  const tonesBefore = await dingTones();
  let bell = 0;
  for (let attempt = 0; attempt < 3 && bell < 1; attempt++) {
    const s2 = await readJson(savePath);
    const st2 = s2.games[s2.activeGameId];
    const study = (st2.studies || []).find((s) => s.id === "study-dings-2");
    if (study) study.startedAt = Date.now() - 660_000;
    await writeSave(s2);
    const t0 = Date.now();
    while (Date.now() - t0 < 20000) {
      bell = await bellCount();
      if (bell >= 1) break;
      await sleep(1500);
    }
  }
  if (bell < 1) return fail("muted landing never flagged the bell — sight channel failed");
  const tones = await dingTones();
  await screenshot(page, `${SHOTS}/dings-4-muted-flag.png`);
  if (tones !== tonesBefore) return fail(`muted player heard ${tones - tonesBefore} ding tones — the mute did not govern the ding`);
  await evaluate(page, `localStorage.setItem('unbound.muted.v1', '0')`);
  return pass("flag raised in silence; the sight channel stood complete alone");
});

await step("4.0", "no JS exceptions across the whole drive", async () => {
  if (exceptions.length > 0) return fail(`${exceptions.length} exceptions; first: ${exceptions[0]}`);
  return pass("0 exceptions");
});

const failed = results.filter((r) => r.status !== "PASS");
console.log(`\n[dg] ${results.length - failed.length}/${results.length} PASS · exceptions: ${exceptions.length}`);
process.exit(failed.length > 0 ? 1 : 0);
